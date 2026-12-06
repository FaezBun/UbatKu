// UbatKu — ILMU pipeline: extract (image → JSON), analyze (schedule), ask (chat).
// Model strategy, retry and fallback behaviour per design.md §7. All ILMU calls go
// through lib/ilmu.ts so the API key never reaches the client.
import type { ExtractionResult, Jadual, Lang } from "@/shared/types";
import {
  DISCLAIMER,
  MODEL_ANALYZE,
  MODEL_CHAT,
  MODEL_EXTRACT,
  MODEL_OCR_FALLBACK,
  ilmu,
} from "./ilmu";
import { parseLlmJson } from "./llm-json";
import { extractionSchema, jadualSchema } from "./schemas";

/** Typed pipeline error carrying an ApiError code (mapped in the route handler). */
export class PipelineError extends Error {
  constructor(
    public code: "OCR_GAGAL" | "PARSE_GAGAL" | "RATE_LIMITED",
    message: string,
  ) {
    super(message);
  }
}

const EXTRACT_SYSTEM = `You read medicine labels, clinic appointment cards, and MySejahtera appointment screenshots from Malaysian clinics.
Extract ONLY what is shown into JSON with this shape:
{"items":[{"namaLabel":"","warnaBentuk":null,"dos":"","kekerapan":"","masaCadangan":["pagi"],"arahan":null,"tempoh":null,"confidence":"high"}],"temujanji":null,"amaranKabur":[]}
Rules:
- NEVER guess. If text is unclear, set that item's "confidence" to "low" and describe the problem in "amaranKabur".
- Understand local shorthand: 1x1 = once daily, 1x2 = twice daily, 2x1 = one tablet twice daily, b.d. = twice daily, t.d.s. = three times daily, p.c. = after meals, a.c. = before meals, "sebelum tidur" = night before sleep.
- "masaCadangan" values: "pagi", "tengah hari", "petang", "malam".
- "temujanji" (from an appointment card OR a MySejahtera screenshot):
  {"tarikh":"YYYY-MM-DD","masa":"HH:MM","klinik":"","doktor":null,"nota":null,"namaPesakit":null}
  - "tarikh" is ALWAYS YYYY-MM-DD. Convert any shown format: "03 December 2026" or "03 Dec 2026" or "03/12/2026" or "03-12-2026" → "2026-12-03".
  - "masa" is 24-hour HH:MM. Convert "08:30 AM" → "08:30", "2:30 PM" → "14:30". If none shown, null.
  - "klinik": the clinic/facility name, e.g. "Klinik Kesihatan Merlimau" (MySejahtera shows it under "Health Facility"; use the name only, not the address).
  - "doktor": doctor name if present, else null.
  - "namaPesakit": the patient name EXACTLY as printed, if shown anywhere on the label, card or screenshot (e.g. under "Patient Name"). NEVER guess or construct a name; null if not shown. Titles like "BIN/BINTI" stay as printed.
  - "nota": for MySejahtera screenshots include the service, e.g. "Perkhidmatan: Outpatient Treatment". For cards, any useful note, else null.
  - MySejahtera "Appointments" screens show: a date-time line like "03 December 2026, 08:30 AM", then "Patient Name", "Service", and "Health Facility" fields.
  - Medicine labels and appointment data may appear in the same image; extract both. A MySejahtera screenshot usually has NO medicines — set "items" to [].
- If nothing readable is present, return {"items":[],"temujanji":null,"amaranKabur":["No readable text found in the image."]}.
Output JSON only.`;

function analyzeSystemPrompt(lang: Lang): string {
  const language =
    lang === "bm"
      ? "Answer in simple Bahasa Malaysia (primary-school level)."
      : "Answer in simple English (primary-school level).";
  return `You are a careful medication-schedule helper for elderly Malaysian patients.
Build a daily medication schedule from the confirmed JSON the user sends.
${language}
Output JSON only, with this shape:
{"jadualHarian":[{"slot":"Pagi","waktuCadangan":"","ubat":[{"id":"","namaLabel":"","warnaBentuk":null,"dos":""}],"peringatan":""}],"teranganUbat":{"<itemId>":{"fungsiMudah":"","tips":"","amaran":""}},"ringkasan":""}
Rules:
- "slot" values: "Pagi", "Tengah hari", "Petang", "Malam" (morning first).
- Include colour/shape cues so the patient can identify each pill ("ubat darah tinggi warna putih").
- "teranganUbat" is keyed by the item "id" from the input. Keep explanations simple and short.
- "ringkasan" is a short plain-text summary for a WhatsApp message.
- NEVER give medical advice beyond what is printed. Always mention confirming with a pharmacist or clinic when relevant.
- Never invent medicines that are not in the input.`;
}

function chatSystemPrompt(lang: Lang): string {
  const language =
    lang === "bm"
      ? "Jawab ringkas dalam Bahasa Malaysia mudah."
      : "Answer briefly in simple English.";
  return `You are the UbatKu assistant. ${language}
Use ONLY the schedule context provided. For questions about drug interactions, diagnosis,
changing doses, or anything clinical, reply with a short refusal directing the user to a
pharmacist or doctor. You are not a medical advisor.`;
}

function checkRateLimit(e: unknown): void {
  const status = (e as { status?: number })?.status;
  if (status === 429) {
    throw new PipelineError(
      "RATE_LIMITED",
      "ILMU rate limit reached — try again shortly.",
    );
  }
}

function assignIds<T extends { id?: string }>(
  items: T[],
): (T & { id: string })[] {
  return items.map((item) => ({
    ...item,
    id: item.id && item.id.length > 0 ? item.id : crypto.randomUUID(),
  }));
}

/** Image → structured extraction draft (POST /api/extract). */
export async function extractFromImage(
  imageBase64: string,
  mimeType: string,
): Promise<ExtractionResult> {
  const client = ilmu();
  const imageUrl = `data:${mimeType};base64,${imageBase64}`;

  // Attempt 1–2: extraction model with image input + JSON mode.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const completion = await client.chat.completions.create({
        model: MODEL_EXTRACT,
        temperature: 0,
        max_tokens: 2500,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: EXTRACT_SYSTEM },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: imageUrl } },
              {
                type: "text",
                text:
                  attempt === 0
                    ? "Extract the label data as JSON."
                    : "Return ONLY the raw JSON object. No markdown fences, no commentary.",
              },
            ],
          },
        ],
      });
      const raw = completion.choices[0]?.message?.content ?? "";
      const parsed = extractionSchema.parse(parseLlmJson(raw));
      return normalize(parsed);
    } catch (e) {
      checkRateLimit(e);
    }
  }

  // Fallback: specialised OCR model for raw text, then structure the text.
  let transcribed = "";
  try {
    const ocr = await client.chat.completions.create({
      model: MODEL_OCR_FALLBACK,
      temperature: 0,
      max_tokens: 2500,
      messages: [
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: imageUrl } },
            {
              type: "text",
              text: "Transcribe every piece of text visible in this image, line by line. Keep original spelling.",
            },
          ],
        },
      ],
    });
    transcribed = ocr.choices[0]?.message?.content ?? "";
  } catch (e) {
    checkRateLimit(e);
  }

  if (!transcribed.trim()) {
    throw new PipelineError(
      "OCR_GAGAL",
      "Could not read any text from the image. Try a sharper, well-lit photo.",
    );
  }

  try {
    const structured = await client.chat.completions.create({
      model: MODEL_EXTRACT,
      temperature: 0,
      max_tokens: 2500,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: EXTRACT_SYSTEM },
        {
          role: "user",
          content: `Text transcribed from the label photo:\n\n${transcribed}\n\nExtract the data as JSON.`,
        },
      ],
    });
    const parsed = extractionSchema.parse(
      parseLlmJson(structured.choices[0]?.message?.content ?? ""),
    );
    return normalize(parsed);
  } catch (e) {
    checkRateLimit(e);
    throw new PipelineError(
      "PARSE_GAGAL",
      "Could not structure the label data. Please enter the details manually.",
    );
  }
}

function normalize(
  parsed: ReturnType<typeof extractionSchema.parse>,
): ExtractionResult {
  const items = assignIds(parsed.items).map((item) => ({
    ...item,
    warnaBentuk: item.warnaBentuk ?? null,
    arahan: item.arahan ?? null,
    tempoh: item.tempoh ?? null,
  }));
  const t =
    parsed.temujanji && parsed.temujanji.tarikh ? parsed.temujanji : null;
  const temujanji = t
    ? {
        tarikh: t.tarikh,
        masa: t.masa ?? null,
        klinik: t.klinik ?? null,
        doktor: t.doktor ?? null,
        nota: t.nota ?? null,
        // Transient prefill field — not persisted (see shared/types.ts).
        namaPesakit: t.namaPesakit?.trim() || null,
      }
    : null;
  const perluSemak =
    parsed.perluSemak ??
    (items.some((i) => i.confidence === "low") ||
      parsed.amaranKabur.length > 0);
  return { items, temujanji, amaranKabur: parsed.amaranKabur, perluSemak };
}

// Canonical slot labels for deterministic fallback placement when the model
// omits a slot's `ubat` membership (the schema defaults it to []).
const SLOT_LABEL_BY_MASA: Record<string, string> = {
  pagi: "Pagi",
  "tengah hari": "Tengah hari",
  tengahari: "Tengah hari",
  petang: "Petang",
  malam: "Malam",
};

/**
 * C1 invariant: every confirmed medicine must appear in at least one slot.
 * When a model response is schema-valid but omits slot medicines, rebuild the
 * missing membership deterministically from the extraction's masaCadangan so
 * the saved schedule never renders "0 jenis ubat" for a confirmed medicine.
 */
function mergeMissingMedicines(
  slots: Jadual["jadualHarian"],
  missing: ExtractionResult["items"],
): Jadual["jadualHarian"] {
  const result = slots.map((s) => ({ ...s, ubat: [...s.ubat] }));
  const findSlot = (label: string) =>
    result.find((s) => s.slot.trim().toLowerCase() === label.toLowerCase());
  for (const item of missing) {
    const wantedLabels = [
      ...new Set(
        item.masaCadangan
          .map((m) => SLOT_LABEL_BY_MASA[m.trim().toLowerCase()])
          .filter((label): label is string => Boolean(label)),
      ),
    ];
    const labels =
      wantedLabels.length > 0 ? wantedLabels : [SLOT_LABEL_BY_MASA.pagi];
    for (const label of labels) {
      let slot = findSlot(label);
      if (!slot) {
        if (result.length > 0 && wantedLabels.length === 0) {
          // No timing hint at all: append to the first existing slot.
          slot = result[0];
        } else {
          slot = { slot: label, waktuCadangan: "", ubat: [], peringatan: "" };
          result.push(slot);
        }
      }
      if (!slot.ubat.some((u) => u.id === item.id)) {
        slot.ubat.push({
          id: item.id,
          namaLabel: item.namaLabel,
          warnaBentuk: item.warnaBentuk ?? null,
          dos: item.dos,
        });
      }
    }
  }
  return result;
}

/** Confirmed extraction → friendly schedule (POST /api/analyze). */
export async function analyzeExtraction(
  extraction: ExtractionResult,
  lang: Lang,
): Promise<Jadual> {
  const client = ilmu();
  const ids = extraction.items.map((i) => i.id);

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const completion = await client.chat.completions.create({
        model: MODEL_ANALYZE,
        temperature: 0.3,
        max_tokens: 3500,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: analyzeSystemPrompt(lang) },
          {
            role: "user",
            content:
              attempt === 0
                ? JSON.stringify(extraction)
                : `${JSON.stringify(extraction)}\n\nReturn ONLY the raw JSON object matching the required shape. Use only these item ids: ${ids.join(", ")}.`,
          },
        ],
      });
      const raw = completion.choices[0]?.message?.content ?? "";
      const parsed = jadualSchema.parse(parseLlmJson(raw));

      // Keep only teranganUbat entries for known ids; fill missing keys.
      const teranganUbat: Jadual["teranganUbat"] = {};
      for (const id of ids) {
        teranganUbat[id] = parsed.teranganUbat[id] ?? {
          fungsiMudah: "",
          tips: "",
          amaran: "",
        };
      }

      // Slots: fall back to extraction ids by name; normalise nullish fields.
      const idByNama = new Map(
        extraction.items.map((i) => [i.namaLabel, i.id]),
      );
      const jadualHarian = parsed.jadualHarian.map((s) => ({
        slot: s.slot,
        waktuCadangan: s.waktuCadangan,
        ubat: s.ubat.map((u) => ({
          id: u.id ?? idByNama.get(u.namaLabel) ?? u.namaLabel,
          namaLabel: u.namaLabel,
          warnaBentuk: u.warnaBentuk ?? null,
          dos: u.dos,
        })),
        peringatan: s.peringatan,
      }));

      // C1: every confirmed medicine must land in ≥1 slot (see helper above).
      // Retry once to get a natural model answer; otherwise repair locally.
      const covered = new Set(
        jadualHarian.flatMap((s) => s.ubat.map((u) => u.id)),
      );
      const missing = extraction.items.filter((i) => !covered.has(i.id));
      if (missing.length > 0) {
        if (attempt === 0) continue;
        console.warn(
          `[ubatku] analyze: ${missing.length} medicine(s) missing from slots — repaired deterministically`,
        );
      }
      const finalSlots =
        missing.length > 0
          ? mergeMissingMedicines(jadualHarian, missing)
          : jadualHarian;

      return {
        jadualHarian: finalSlots,
        teranganUbat,
        ringkasan: parsed.ringkasan,
        disclaimer: DISCLAIMER[lang], // server-side, never model-generated
      };
    } catch (e) {
      checkRateLimit(e);
    }
  }
  throw new PipelineError(
    "PARSE_GAGAL",
    "Could not generate the schedule. Please try again.",
  );
}

/** Follow-up chat with schedule context (POST /api/ask, P1). */
export async function askQuestion(input: {
  question: string;
  context: unknown;
  history: { role: "user" | "assistant"; content: string }[];
  lang: Lang;
}): Promise<string> {
  const client = ilmu();
  const completion = await client.chat.completions.create({
    model: MODEL_CHAT,
    temperature: 0.5,
    max_tokens: 600,
    messages: [
      { role: "system", content: chatSystemPrompt(input.lang) },
      {
        role: "system",
        content: `Schedule context (JSON):\n${JSON.stringify(input.context)}`,
      },
      ...input.history,
      { role: "user", content: input.question },
    ],
  });
  return (
    completion.choices[0]?.message?.content ??
    (input.lang === "bm"
      ? "Maaf, tiada jawapan. Cuba tanya semula."
      : "Sorry, no answer. Please try again.")
  );
}

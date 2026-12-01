import type { NextRequest } from "next/server";
import type { ExtractionResult } from "@/shared/types";
import { apiError, internalError } from "@/lib/api-error";
import { PipelineError, analyzeExtraction } from "@/lib/pipeline";
import { analyzeRequestSchema } from "@/lib/schemas";

// POST /api/analyze — user-confirmed extraction → daily schedule + explanations.
export async function POST(request: NextRequest) {
  try {
    const parsed = analyzeRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return apiError(400, "BAD_REQUEST", "Send { extraction, lang }.");
    }
    const { extraction, lang } = parsed.data;

    // Normalise to the wire contract: assign ids, turn undefined → null.
    const withIds: ExtractionResult = {
      items: extraction.items.map((item) => ({
        id: item.id && item.id.length > 0 ? item.id : crypto.randomUUID(),
        namaLabel: item.namaLabel,
        warnaBentuk: item.warnaBentuk ?? null,
        dos: item.dos,
        kekerapan: item.kekerapan,
        masaCadangan: item.masaCadangan ?? [],
        arahan: item.arahan ?? null,
        tempoh: item.tempoh ?? null,
        confidence: item.confidence,
      })),
      temujanji: extraction.temujanji
        ? {
            tarikh: extraction.temujanji.tarikh,
            masa: extraction.temujanji.masa ?? null,
            klinik: extraction.temujanji.klinik ?? null,
            doktor: extraction.temujanji.doktor ?? null,
            nota: extraction.temujanji.nota ?? null,
          }
        : null,
      amaranKabur: extraction.amaranKabur ?? [],
      perluSemak: extraction.perluSemak ?? false,
    };

    const jadual = await analyzeExtraction(withIds, lang);
    return Response.json({ ...jadual, extraction: withIds });
  } catch (e) {
    if (e instanceof PipelineError) {
      const status = e.code === "RATE_LIMITED" ? 429 : 502;
      return apiError(status, e.code, e.message);
    }
    return internalError(e);
  }
}

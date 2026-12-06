// UbatKu — boundary validation of ILMU output and request bodies (design.md §7).
// LLM output is validated loosely here; the wire contract lives in shared/types.ts.
import { z } from "zod";

export const langSchema = z.enum(["bm", "en"]);

export const ubatItemSchema = z.object({
  id: z.string().optional(),
  namaLabel: z.string().min(1),
  warnaBentuk: z.string().nullish(),
  dos: z.string().default(""),
  kekerapan: z.string().default(""),
  masaCadangan: z.array(z.string()).default([]),
  arahan: z.string().nullish(),
  tempoh: z.string().nullish(),
  confidence: z.enum(["high", "low"]).default("low"),
});

export const temujanjiSchema = z.object({
  tarikh: z.string().default(""),
  masa: z.string().nullish(),
  klinik: z.string().nullish(),
  doktor: z.string().nullish(),
  nota: z.string().nullish(),
  // Transient prefill field — see shared/types.ts Temujanji.namaPesakit.
  namaPesakit: z.string().nullish(),
});

export const extractionSchema = z.object({
  items: z.array(ubatItemSchema).default([]),
  temujanji: temujanjiSchema.nullish(),
  amaranKabur: z.array(z.string()).default([]),
  perluSemak: z.boolean().optional(),
});

export const teranganSchema = z.object({
  fungsiMudah: z.string().default(""),
  tips: z.string().default(""),
  amaran: z.string().default(""),
});

export const slotUbatSchema = z.object({
  id: z.string().optional(),
  namaLabel: z.string(),
  warnaBentuk: z.string().nullish(),
  dos: z.string().default(""),
});

export const slotSchema = z.object({
  slot: z.string(),
  waktuCadangan: z.string().default(""),
  ubat: z.array(slotUbatSchema).default([]),
  peringatan: z.string().default(""),
});

export const jadualSchema = z.object({
  jadualHarian: z.array(slotSchema).default([]),
  teranganUbat: z.record(z.string(), teranganSchema).default({}),
  ringkasan: z.string().default(""),
  disclaimer: z.string().optional(),
});

// ---- Request bodies ----

export const extractRequestSchema = z.object({
  imageBase64: z.string().min(10),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
});

export const analyzeRequestSchema = z.object({
  extraction: extractionSchema,
  lang: langSchema,
});

export const askRequestSchema = z.object({
  question: z.string().min(1),
  context: z.record(z.string(), z.unknown()),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      }),
    )
    .default([]),
  lang: langSchema,
});

export const exportIcsRequestSchema = z.object({
  jadual: jadualSchema,
  temujanji: temujanjiSchema.nullish(),
  tarikhMula: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lang: langSchema,
});

export const createRekodRequestSchema = z.object({
  nama: z.string().min(1),
  lang: langSchema.default("bm"),
});

export const updateRekodRequestSchema = z.object({
  nama: z.string().min(1).optional(),
  lang: langSchema.optional(),
  extraction: extractionSchema.optional(),
  jadual: jadualSchema.optional(),
});

// ---- EXP-04 routine cue (display-only context per slot) ----

/**
 * Slot names are free strings in SlotMasa, so validate the shape here and let
 * the route's owner-scoped existence check decide whether the record actually
 * has that slot. This matches the check-in route and tolerates future slots.
 */
export const rutinSlotSchema = z.string().trim().min(1).max(40);

const RUTIN_CUE_MAX = 120;
const controlChars = /[\u0000-\u001f\u007f]/;

export const rutinUpdateRequestSchema = z.object({
  slot: rutinSlotSchema,
  // Trim before validating: an empty string is valid and means "remove".
  cue: z
    .string()
    .nullable()
    .transform((value) => (value === null ? null : value.trim()))
    .refine(
      (value) =>
        value === null ||
        (value.length <= RUTIN_CUE_MAX && !controlChars.test(value)),
      { message: "Cue mesti 120 aksara atau kurang, tanpa aksara kawalan." },
    ),
});

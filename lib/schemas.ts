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

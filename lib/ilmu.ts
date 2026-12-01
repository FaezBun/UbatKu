import OpenAI from "openai";
import type { Lang } from "@/shared/types";

/** ILMU API (YTL AI Labs) — OpenAI-compatible. See design.md §7. */
export const ILMU_BASE_URL = process.env.ILMU_BASE_URL ?? "https://api.ilmu.ai/v1";

// Model strategy (design.md §7)
export const MODEL_EXTRACT = "ilmu-mini-v3.3"; // image → JSON (cheap, fast, JSON mode)
export const MODEL_OCR_FALLBACK = "ilmu-vision-v1.3"; // OCR fallback for messy labels
export const MODEL_ANALYZE = "ilmu-v3.1"; // schedule + explanations (reasoning)
export const MODEL_CHAT = "ilmu-mini-v3.3"; // follow-up chat

let client: OpenAI | null = null;

export function ilmu(): OpenAI {
  if (!client) {
    const apiKey = process.env.ILMU_API_KEY;
    if (!apiKey) {
      throw new Error("ILMU_API_KEY is not set (see .env / .env.example)");
    }
    client = new OpenAI({ apiKey, baseURL: ILMU_BASE_URL });
  }
  return client;
}

/** Server-side disclaimer — never model-generated (PRD §11). */
export const DISCLAIMER: Record<Lang, string> = {
  bm: "UbatKu membantu membaca dan menyusun maklumat ubat anda. Ia bukan nasihat perubatan. Sahkan jadual dengan farmasi atau klinik anda.",
  en: "UbatKu helps read and organise your medication information. It is not medical advice. Confirm the schedule with your pharmacist or clinic.",
};

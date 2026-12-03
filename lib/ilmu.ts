import OpenAI from "openai";
import type { Lang } from "@/shared/types";

/** ILMU API (YTL AI Labs) — OpenAI-compatible. See design.md §7. */
export const ILMU_BASE_URL =
  process.env.ILMU_BASE_URL ?? "https://api.ilmu.ai/v1";

// Model configuration (configured behaviour) — since 2026-12-03 all four
// roles use ilmu-glm-5.3-flash. The original multi-model design (design.md
// §7: mini-v3.3 / v3.1 / vision-v1.3) was set aside that day when those
// models returned 403 model_not_allowed (observed access restriction; the
// account-specific cause was never established — ILMU's error docs define
// 403 model_not_allowed as "model not available to your organisation").
// Limited test: one blank-image call with flash returned HTTP 200 ("A blank
// white image") — that is not proof of extraction accuracy or full
// image+JSON compatibility. Any future model change requires an explicit
// team decision and compatibility checks (image input, JSON mode); never
// change these constants just to match documentation.
export const MODEL_EXTRACT = "ilmu-glm-5.3-flash"; // image → JSON (vision-capable, fast)
export const MODEL_OCR_FALLBACK = "ilmu-glm-5.3-flash"; // OCR fallback for messy labels
export const MODEL_ANALYZE = "ilmu-glm-5.3-flash"; // schedule + explanations
export const MODEL_CHAT = "ilmu-glm-5.3-flash"; // follow-up chat
export const MODEL_TTS = "ilmu-tts-v2.1"; // "Baca Untuk Saya" — verify access before UI work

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

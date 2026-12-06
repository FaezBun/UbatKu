import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, internalError } from "@/lib/api-error";
import { MODEL_TTS, ilmu } from "@/lib/ilmu";
import { rateLimit, rateLimited } from "@/lib/rate-limit";

const ttsSchema = z.object({
  teks: z.string().min(1).max(2000),
  lang: z.enum(["bm", "en"]).default("bm"),
});

// POST /api/tts — text → ILMU text-to-speech (ilmu-tts-v2.1) → audio stream.
// Voices are evidence-tested; the backend passes through whatever ILMU serves.
export async function POST(request: NextRequest) {
  try {
    // C2: paid, unauthenticated endpoint — per-IP limit before any LLM work.
    const retryAfter = rateLimit(request, {
      name: "tts",
      limit: 15,
      windowMs: 60_000,
    });
    if (retryAfter !== null) return rateLimited(retryAfter);

    const parsed = ttsSchema.safeParse(await request.json());
    if (!parsed.success) {
      return apiError(400, "BAD_REQUEST", "Send { teks, lang }.");
    }
    const { teks, lang } = parsed.data;

    const client = ilmu();
    // Voice verified against the API (2026-12-03): supported names include
    // nova/shimmer/ash… — "female" is rejected with HTTP 400.
    const speech = await client.audio.speech.create({
      model: MODEL_TTS,
      voice: "nova",
      input: teks,
    });

    const buffer = await speech.arrayBuffer();
    return new Response(buffer, {
      headers: {
        "content-type": speech.headers.get("content-type") ?? "audio/mpeg",
        "content-disposition": 'inline; filename="ubatku-tts.mp3"',
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    const status = (e as { status?: number })?.status;
    if (status === 429) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Had laju dicapai — cuba sebentar lagi.",
      );
    }
    return internalError(e);
  }
}

import type { NextRequest } from "next/server";
import { apiError, internalError } from "@/lib/api-error";
import { PipelineError, extractFromImage } from "@/lib/pipeline";
import { rateLimit, rateLimited } from "@/lib/rate-limit";
import { extractRequestSchema } from "@/lib/schemas";

const MAX_BASE64_BYTES = 7_000_000; // ~5 MB decoded — protects request size (NFR-05)

// POST /api/extract — image → structured extraction draft (design.md §6).
export async function POST(request: NextRequest) {
  try {
    // C2: paid, unauthenticated endpoint — per-IP limit before any LLM work.
    const retryAfter = rateLimit(request, {
      name: "extract",
      limit: 10,
      windowMs: 60_000,
    });
    if (retryAfter !== null) return rateLimited(retryAfter);

    const parsed = extractRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return apiError(
        400,
        "IMAGE_FORMAT",
        "Send { imageBase64, mimeType } with a JPEG, PNG or WebP image.",
      );
    }
    const { imageBase64, mimeType } = parsed.data;
    if (imageBase64.length > MAX_BASE64_BYTES) {
      return apiError(
        400,
        "IMAGE_TOO_LARGE",
        "Image too large — max ~5 MB. Try a smaller photo.",
      );
    }

    const extraction = await extractFromImage(imageBase64, mimeType);
    return Response.json(extraction);
  } catch (e) {
    if (e instanceof PipelineError) {
      const status =
        e.code === "RATE_LIMITED" ? 429 : e.code === "OCR_GAGAL" ? 422 : 502;
      return apiError(status, e.code, e.message);
    }
    return internalError(e);
  }
}

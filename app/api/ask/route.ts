import type { NextRequest } from "next/server";
import { apiError, internalError } from "@/lib/api-error";
import { PipelineError, askQuestion } from "@/lib/pipeline";
import { askRequestSchema } from "@/lib/schemas";

// POST /api/ask — follow-up chat using the confirmed schedule as context (P1).
export async function POST(request: NextRequest) {
  try {
    const parsed = askRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return apiError(400, "BAD_REQUEST", "Send { question, context, history, lang }.");
    }
    const answer = await askQuestion(parsed.data);
    return Response.json({ answer });
  } catch (e) {
    if (e instanceof PipelineError) {
      const status = e.code === "RATE_LIMITED" ? 429 : 502;
      return apiError(status, e.code, e.message);
    }
    return internalError(e);
  }
}

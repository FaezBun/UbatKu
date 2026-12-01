import type { ApiError } from "@/shared/types";

type ApiErrorCode = ApiError["error"]["code"];

/** Standard error envelope for every API route (design.md §6, shared/types.ts). */
export function apiError(status: number, code: ApiErrorCode, message: string): Response {
  const body: ApiError = { error: { code, message } };
  return Response.json(body, { status });
}

/** Catch-all for unexpected failures — never leak stack traces or keys. */
export function internalError(e: unknown): Response {
  const message = e instanceof Error ? e.message : String(e);
  console.error("[ubatku] internal error:", message);
  return apiError(500, "INTERNAL", "Something went wrong. Please try again.");
}

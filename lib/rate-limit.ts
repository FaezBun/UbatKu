// UbatKu — in-memory per-IP rate limiting for the unauthenticated paid LLM
// endpoints (design.md §10). The deployment runs a single Node container
// (deploy/Dockerfile → `node server.js`), so a process-local fixed window is
// sufficient; nothing is shared across replicas.
import { apiError } from "./api-error";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_KEYS = 10_000;

export function clientIp(request: Request): string {
  // Behind Tailscale Funnel / a Cloudflare tunnel the left-most entry is the
  // original client. Header values are only used as a bucket key, never auth.
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

/**
 * Fixed-window limiter. Returns null when the request may proceed, or the
 * number of seconds to wait (retry-after) when the window is exhausted.
 */
export function rateLimit(
  request: Request,
  options: { name: string; limit: number; windowMs: number },
): number | null {
  const key = `${options.name}:${clientIp(request)}`;
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    if (buckets.size >= MAX_KEYS) {
      for (const [k, b] of buckets) {
        if (b.resetAt <= now) buckets.delete(k);
      }
      if (buckets.size >= MAX_KEYS) buckets.clear();
    }
    buckets.set(key, { count: 1, resetAt: now + options.windowMs });
    return null;
  }

  if (bucket.count >= options.limit) {
    return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  }
  bucket.count += 1;
  return null;
}

/** 429 envelope with a Retry-After header, matching shared/types.ts ApiError. */
export function rateLimited(retryAfterSeconds: number): Response {
  const response = apiError(
    429,
    "RATE_LIMITED",
    "Terlalu banyak permintaan — cuba sebentar lagi.",
  );
  response.headers.set("retry-after", String(retryAfterSeconds));
  return response;
}

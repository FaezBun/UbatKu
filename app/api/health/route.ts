import type { NextRequest } from "next/server";

/**
 * GET /api/health — lightweight liveness check used by deploy/deploy.sh.
 * Must never call the ILMU API (no cost, no latency).
 */
export async function GET(request: NextRequest) {
  return Response.json(
    {
      status: "ok",
      app: "ubatku",
      time: new Date().toISOString(),
      echo: request.nextUrl.searchParams.get("t"),
    },
    { headers: { "cache-control": "no-store" } },
  );
}

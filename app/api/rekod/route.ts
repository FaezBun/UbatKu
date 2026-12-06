import type { NextRequest } from "next/server";
import { apiError, internalError } from "@/lib/api-error";
import { getSessionUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { listRekods, toWireRekod } from "@/lib/rekod";
import { createRekodRequestSchema } from "@/lib/schemas";

const include = {
  ubat: true,
  slot: true,
  temujanji: true,
  rutin: true,
} as const;

// GET /api/rekod — list the session user's records (?nama= filters by name).
export async function GET(request: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return apiError(401, "UNAUTHORIZED", "Sila log masuk.");

    const nama = request.nextUrl.searchParams.get("nama"); // also keeps this route dynamic
    const rekods = await listRekods(userId, nama);
    return Response.json(rekods);
  } catch (e) {
    return internalError(e);
  }
}

// POST /api/rekod — create an empty record owned by the session user.
export async function POST(request: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return apiError(401, "UNAUTHORIZED", "Sila log masuk.");

    const parsed = createRekodRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return apiError(400, "BAD_REQUEST", "Send { nama, lang }.");
    }
    const row = await db.rekod.create({
      data: { userId, nama: parsed.data.nama, lang: parsed.data.lang },
      include,
    });
    return Response.json(toWireRekod(row), { status: 201 });
  } catch (e) {
    return internalError(e);
  }
}

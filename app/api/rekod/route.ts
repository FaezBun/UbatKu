import type { NextRequest } from "next/server";
import { apiError, internalError } from "@/lib/api-error";
import { db } from "@/lib/db";
import { listRekods, toWireRekod } from "@/lib/rekod";
import { createRekodRequestSchema } from "@/lib/schemas";

const include = { ubat: true, slot: true, temujanji: true } as const;

// GET /api/rekod — list saved records (?nama= filters by name).
export async function GET(request: NextRequest) {
  try {
    const nama = request.nextUrl.searchParams.get("nama"); // also keeps this route dynamic
    const rekods = await listRekods(nama);
    return Response.json(rekods);
  } catch (e) {
    return internalError(e);
  }
}

// POST /api/rekod — create an empty record.
export async function POST(request: NextRequest) {
  try {
    const parsed = createRekodRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return apiError(400, "BAD_REQUEST", "Send { nama, lang }.");
    }
    const row = await db.rekod.create({
      data: { nama: parsed.data.nama, lang: parsed.data.lang },
      include,
    });
    return Response.json(toWireRekod(row), { status: 201 });
  } catch (e) {
    return internalError(e);
  }
}

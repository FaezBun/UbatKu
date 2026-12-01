import type { NextRequest } from "next/server";
import { apiError, internalError } from "@/lib/api-error";
import { db } from "@/lib/db";
import { getRekod, saveRekodContent } from "@/lib/rekod";
import { updateRekodRequestSchema } from "@/lib/schemas";

type Params = { params: Promise<{ id: string }> };

// GET /api/rekod/[id] — full record.
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const rekod = await getRekod(id);
    if (!rekod) return apiError(404, "NOT_FOUND", "Rekod tidak dijumpai.");
    return Response.json(rekod);
  } catch (e) {
    return internalError(e);
  }
}

// PATCH /api/rekod/[id] — save user-confirmed extraction and/or generated jadual.
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const parsed = updateRekodRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return apiError(400, "BAD_REQUEST", "Invalid update body.");
    }
    const rekod = await saveRekodContent(id, parsed.data);
    if (!rekod) return apiError(404, "NOT_FOUND", "Rekod tidak dijumpai.");
    return Response.json(rekod);
  } catch (e) {
    return internalError(e);
  }
}

// DELETE /api/rekod/[id]
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const deleted = await db.rekod.deleteMany({ where: { id } });
    if (deleted.count === 0) return apiError(404, "NOT_FOUND", "Rekod tidak dijumpai.");
    return Response.json({ ok: true });
  } catch (e) {
    return internalError(e);
  }
}

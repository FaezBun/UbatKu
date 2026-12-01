import type { NextRequest } from "next/server";
import { apiError, internalError } from "@/lib/api-error";
import { getSessionUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { getRekod, saveRekodContent } from "@/lib/rekod";
import { updateRekodRequestSchema } from "@/lib/schemas";

type Params = { params: Promise<{ id: string }> };

// GET /api/rekod/[id] — full record (owner only).
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return apiError(401, "UNAUTHORIZED", "Sila log masuk.");

    const { id } = await params;
    const rekod = await getRekod(id, userId);
    if (!rekod) return apiError(404, "NOT_FOUND", "Rekod tidak dijumpai.");
    return Response.json(rekod);
  } catch (e) {
    return internalError(e);
  }
}

// PATCH /api/rekod/[id] — save user-confirmed extraction and/or generated jadual.
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return apiError(401, "UNAUTHORIZED", "Sila log masuk.");

    const { id } = await params;
    const parsed = updateRekodRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return apiError(400, "BAD_REQUEST", "Invalid update body.");
    }
    const rekod = await saveRekodContent(id, userId, parsed.data);
    if (!rekod) return apiError(404, "NOT_FOUND", "Rekod tidak dijumpai.");
    return Response.json(rekod);
  } catch (e) {
    return internalError(e);
  }
}

// DELETE /api/rekod/[id] — remove the record (owner only).
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return apiError(401, "UNAUTHORIZED", "Sila log masuk.");

    const { id } = await params;
    const deleted = await db.rekod.deleteMany({ where: { id, userId } });
    if (deleted.count === 0) return apiError(404, "NOT_FOUND", "Rekod tidak dijumpai.");
    return Response.json({ ok: true });
  } catch (e) {
    return internalError(e);
  }
}

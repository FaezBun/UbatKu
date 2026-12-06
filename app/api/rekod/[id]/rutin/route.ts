import type { NextRequest } from "next/server";
import { apiError, internalError } from "@/lib/api-error";
import { getSessionUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { rutinUpdateRequestSchema } from "@/lib/schemas";
import type { RutinUpdateResponse } from "@/shared/types";

type Params = { params: Promise<{ id: string }> };

// PUT /api/rekod/[id]/rutin — set or clear one slot's display-only routine cue.
// EXP-04: the cue is context only; it never changes the jadual, timing,
// ICS/WhatsApp/TTS output or check-off behaviour.
export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return apiError(401, "UNAUTHORIZED", "Sila log masuk.");

    const { id } = await params;
    // Owner scoping and slot validation happen before any write.
    const rekod = await db.rekod.findFirst({
      where: { id, userId },
      select: { slot: { select: { slot: true } } },
    });
    if (!rekod) return apiError(404, "NOT_FOUND", "Rekod tidak dijumpai.");

    const parsed = rutinUpdateRequestSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return apiError(
        400,
        "BAD_REQUEST",
        "Send { slot, cue }: cue must be one line of at most 120 characters, or null.",
      );
    }
    const { slot, cue } = parsed.data;

    if (!rekod.slot.some((s) => s.slot === slot)) {
      return apiError(400, "BAD_REQUEST", "Slot tidak sah untuk rekod ini.");
    }

    // Empty string and null both mean "remove" — idempotent either way.
    if (cue === null || cue === "") {
      await db.routineCue.deleteMany({ where: { rekodId: id, slot } });
      const body: RutinUpdateResponse = { slot, cue: null };
      return Response.json(body);
    }

    const row = await db.routineCue.upsert({
      where: { rekodId_slot: { rekodId: id, slot } },
      update: { cue },
      create: { rekodId: id, slot, cue },
    });
    const body: RutinUpdateResponse = { slot: row.slot, cue: row.cue };
    return Response.json(body);
  } catch (e) {
    return internalError(e);
  }
}

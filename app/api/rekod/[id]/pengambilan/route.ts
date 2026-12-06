import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, internalError } from "@/lib/api-error";
import { getSessionUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Pengambilan, PengambilanListResponse } from "@/shared/types";

const toggleSchema = z.object({
  slot: z.string().min(1),
  tarikh: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

type Params = { params: Promise<{ id: string }> };

// The product targets Malaysia. Containers run UTC, so "today" must be
// computed in Asia/Kuala_Lumpur or a MYT user between 00:00–08:00 is told
// "Tarikh belum tiba lagi" for their own today's date (M1).
const MYT_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kuala_Lumpur",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function todayInMalaysia(): string {
  return MYT_DATE.format(new Date());
}

function malaysiaDateDaysAgo(days: number): string {
  return MYT_DATE.format(new Date(Date.now() - days * 86_400_000));
}

/**
 * Streak = consecutive days (ending today, or yesterday when today is not yet
 * complete) on which EVERY slot in the schedule was checked off.
 */
function computeStreak(
  rows: Pengambilan[],
  slotNames: string[],
  today: string,
): number {
  if (slotNames.length === 0) return 0;
  const takenByDay = new Map<string, Set<string>>();
  for (const r of rows) {
    const set = takenByDay.get(r.tarikh) ?? new Set<string>();
    set.add(r.slot);
    takenByDay.set(r.tarikh, set);
  }
  const complete = (day: string) => {
    const set = takenByDay.get(day);
    return Boolean(set) && slotNames.every((s) => set!.has(s));
  };

  let streak = 0;
  // Start from yesterday if today is not (yet) complete, so an in-progress day
  // doesn't break the streak.
  let cursor = new Date(today + "T00:00:00");
  if (!complete(today)) cursor.setDate(cursor.getDate() - 1);
  // Walk back day by day.
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  while (complete(iso(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// GET /api/rekod/[id]/pengambilan?dari=YYYY-MM-DD&hingga=YYYY-MM-DD
// Returns check-offs in range + current streak.
export async function GET(request: NextRequest, { params }: Params) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return apiError(401, "UNAUTHORIZED", "Sila log masuk.");

    const { id } = await params;
    const rekod = await db.rekod.findFirst({ where: { id, userId } });
    if (!rekod) return apiError(404, "NOT_FOUND", "Rekod tidak dijumpai.");

    const dari = request.nextUrl.searchParams.get("dari");
    const hingga = request.nextUrl.searchParams.get("hingga");

    const rows = await db.pengambilan.findMany({
      where: {
        rekodId: id,
        ...(dari || hingga
          ? { tarikh: { gte: dari ?? undefined, lte: hingga ?? undefined } }
          : {}),
      },
      orderBy: { diambilPada: "desc" },
    });

    // Streak needs the full history (bounded: last 90 days is plenty).
    const cutoff = malaysiaDateDaysAgo(90);
    const allRows = await db.pengambilan.findMany({
      where: { rekodId: id, tarikh: { gte: cutoff } },
      select: { slot: true, tarikh: true },
    });

    const slotNames = (
      await db.slotMasa.findMany({
        where: { rekodId: id },
        select: { slot: true },
      })
    ).map((s) => s.slot);

    const today = todayInMalaysia(); // MYT date, not the container's UTC date
    const body: PengambilanListResponse = {
      pengambilan: rows.map((r) => ({
        id: r.id,
        slot: r.slot,
        tarikh: r.tarikh,
        diambilPada: r.diambilPada.toISOString(),
      })),
      streak: computeStreak(
        allRows.map((r) => ({
          id: "",
          slot: r.slot,
          tarikh: r.tarikh,
          diambilPada: "",
        })),
        slotNames,
        today,
      ),
    };
    return Response.json(body);
  } catch (e) {
    return internalError(e);
  }
}

// POST /api/rekod/[id]/pengambilan — toggle a slot on a day (check / undo).
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return apiError(401, "UNAUTHORIZED", "Sila log masuk.");

    const { id } = await params;
    const rekod = await db.rekod.findFirst({ where: { id, userId } });
    if (!rekod) return apiError(404, "NOT_FOUND", "Rekod tidak dijumpai.");

    const parsed = toggleSchema.safeParse(await request.json());
    if (!parsed.success) {
      return apiError(400, "BAD_REQUEST", "Send { slot, tarikh }.");
    }
    const { slot, tarikh } = parsed.data;

    // Future-dated check-offs make no sense; block them (MYT today).
    const todayIso = todayInMalaysia();
    if (tarikh > todayIso) {
      return apiError(400, "BAD_REQUEST", "Tarikh belum tiba lagi.");
    }

    const existing = await db.pengambilan.findUnique({
      where: { rekodId_slot_tarikh: { rekodId: id, slot, tarikh } },
    });

    if (existing) {
      await db.pengambilan.delete({ where: { id: existing.id } });
      return Response.json({ taken: false });
    }

    const created = await db.pengambilan.create({
      data: { rekodId: id, slot, tarikh },
    });
    return Response.json(
      {
        taken: true,
        pengambilan: {
          id: created.id,
          slot: created.slot,
          tarikh: created.tarikh,
          diambilPada: created.diambilPada.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (e) {
    return internalError(e);
  }
}

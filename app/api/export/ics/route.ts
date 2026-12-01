import type { NextRequest } from "next/server";
import type { Jadual, Temujanji } from "@/shared/types";
import { apiError, internalError } from "@/lib/api-error";
import { buildIcs } from "@/lib/ics";
import { exportIcsRequestSchema } from "@/lib/schemas";

// POST /api/export/ics — schedule + appointment → .ics calendar file (FR-08).
export async function POST(request: NextRequest) {
  try {
    const parsed = exportIcsRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return apiError(400, "BAD_REQUEST", "Send { jadual, temujanji, tarikhMula, lang }.");
    }
    const { jadual, temujanji, tarikhMula, lang } = parsed.data;

    // Normalise zod output to the wire contract (undefined → null).
    const strictJadual: Jadual = {
      jadualHarian: jadual.jadualHarian.map((s) => ({
        slot: s.slot,
        waktuCadangan: s.waktuCadangan,
        ubat: s.ubat.map((u) => ({
          id: u.id ?? "",
          namaLabel: u.namaLabel,
          warnaBentuk: u.warnaBentuk ?? null,
          dos: u.dos,
        })),
        peringatan: s.peringatan,
      })),
      teranganUbat: jadual.teranganUbat,
      ringkasan: jadual.ringkasan,
      disclaimer: jadual.disclaimer ?? "",
    };
    const strictTemujanji: Temujanji | null = temujanji
      ? {
          tarikh: temujanji.tarikh,
          masa: temujanji.masa ?? null,
          klinik: temujanji.klinik ?? null,
          doktor: temujanji.doktor ?? null,
          nota: temujanji.nota ?? null,
        }
      : null;

    const ics = buildIcs({
      jadual: strictJadual,
      temujanji: strictTemujanji,
      tarikhMula,
      lang,
    });
    return new Response(ics, {
      headers: {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": 'attachment; filename="ubatku-jadual.ics"',
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    return internalError(e);
  }
}

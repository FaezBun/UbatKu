// UbatKu — WhatsApp share text builder: sorted by time of day (Pagi → Malam)
// with meal instructions, appointment and disclaimer.
import { formatTarikh } from "./format";
import type { Lang, Rekod } from "@/shared/types";

/** Canonical time-of-day order; shared by the share text and the schedule
 *  view (FE-04) so both present Pagi → Tengah hari → Petang → Malam. */
export const SLOT_ORDER = ["Pagi", "Tengah hari", "Petang", "Malam"];
const SLOT_EMOJI: Record<string, string> = {
  Pagi: "🌅",
  "Tengah hari": "☀️",
  Petang: "🌇",
  Malam: "🌙",
};

function slotRank(slot: string): number {
  const i = SLOT_ORDER.indexOf(slot);
  return i === -1 ? 99 : i;
}

export function buildWhatsAppText(rekod: Rekod, lang: Lang): string {
  const bm = lang === "bm";
  const lines: string[] = [];

  lines.push(
    bm
      ? `💊 *Jadual Ubat — ${rekod.nama}*`
      : `💊 *Medicine Schedule — ${rekod.nama}*`,
  );

  const slots = [...rekod.jadual.jadualHarian].sort(
    (a, b) => slotRank(a.slot) - slotRank(b.slot),
  );

  for (const slot of slots) {
    lines.push("");
    lines.push(
      `${SLOT_EMOJI[slot.slot] ?? "🕒"} *${slot.slot}*${slot.waktuCadangan ? ` (${slot.waktuCadangan})` : ""}`,
    );
    for (const u of slot.ubat) {
      lines.push(
        `• ${u.namaLabel} — ${u.dos}${u.warnaBentuk ? ` (${u.warnaBentuk})` : ""}`,
      );
    }
    if (slot.peringatan) lines.push(`✅ ${slot.peringatan}`);
  }

  const tm = rekod.extraction.temujanji;
  if (tm?.tarikh) {
    lines.push("");
    lines.push(
      (bm ? "📅 *Temujanji:* " : "📅 *Appointment:* ") +
        `${formatTarikh(tm.tarikh)}${tm.masa ? ` ${tm.masa}` : ""}${tm.klinik ? ` — ${tm.klinik}` : ""}${tm.doktor ? ` (${tm.doktor})` : ""}`,
    );
    if (tm.nota) lines.push(`   ${tm.nota}`);
  }

  lines.push("");
  lines.push(
    rekod.jadual.disclaimer ||
      (bm
        ? "UbatKu membantu menyusun maklumat ubat. Bukan nasihat perubatan — sahkan dengan farmasi/klinik."
        : "UbatKu organises medication info. Not medical advice — confirm with a pharmacist/clinic."),
  );

  return lines.join("\n");
}

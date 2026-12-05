// UbatKu — WhatsApp share text builder: sorted by time of day (Pagi → Malam)
// with meal instructions, appointment and disclaimer.
import { formatTarikh, formatMasaDiambil, localDateIso } from "./format";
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

/** "Baca Untuk Saya" — schedule as speakable text (BM/EN). */
export function buildTtsText(rekod: Rekod, lang: Lang): string {
  const bm = lang === "bm";
  const parts: string[] = [
    bm ? `Jadual ubat ${rekod.nama}.` : `Medicine schedule for ${rekod.nama}.`,
  ];
  const slots = [...rekod.jadual.jadualHarian].sort(
    (a, b) => slotRank(a.slot) - slotRank(b.slot),
  );
  for (const slot of slots) {
    const meds = slot.ubat
      .map(
        (u) =>
          `${u.dos} ${u.namaLabel}${u.warnaBentuk ? `, ${u.warnaBentuk}` : ""}`,
      )
      .join(bm ? ", dan " : ", and ");
    parts.push(
      `${slot.slot}${slot.waktuCadangan ? `, ${slot.waktuCadangan}` : ""}: ${meds}.`,
    );
  }
  const tm = rekod.extraction.temujanji;
  if (tm?.tarikh) {
    parts.push(
      (bm
        ? `Temujanji klinik pada ${formatTarikh(tm.tarikh)}`
        : `Clinic appointment on ${formatTarikh(tm.tarikh)}`) +
        (tm.masa ? ` ${tm.masa}` : "") +
        (tm.klinik ? (bm ? ` di ${tm.klinik}` : ` at ${tm.klinik}`) : "") +
        ".",
    );
  }
  return parts.join(" ");
}

/** Adherence progress for the WhatsApp share: today's slot states + streak. */
export function buildProgressText(
  rekod: Rekod,
  takenToday: Record<string, { slot: string; diambilPada: string }>,
  streak: number,
  lang: Lang,
): string {
  const bm = lang === "bm";
  const slots = [...rekod.jadual.jadualHarian].sort(
    (a, b) => slotRank(a.slot) - slotRank(b.slot),
  );
  const lines: string[] = [
    bm
      ? `💊 *Progress ubat — ${rekod.nama} (${formatTarikh(localDateIso())})*`
      : `💊 *Medicine progress — ${rekod.nama} (${formatTarikh(localDateIso())})*`,
  ];
  for (const slot of slots) {
    const taken = takenToday[slot.slot];
    if (taken) {
      const time = formatMasaDiambil(taken.diambilPada, lang);
      lines.push(`✅ ${slot.slot} — ${bm ? "ditanda" : "ticked"} ${time}`);
    } else {
      lines.push(
        `⬜ ${slot.slot} — ${bm ? "belum ditanda" : "not marked yet"}`,
      );
    }
  }
  if (streak > 0) {
    lines.push(`🔥 ${streak} ${bm ? "hari berturut-turut" : "days in a row"}`);
  }
  return lines.join("\n");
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

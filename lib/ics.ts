// UbatKu — RFC 5545 calendar export (FR-08). Server-side only (design.md §6).
import type { Jadual, Lang, Temujanji } from "@/shared/types";

const MAX_LINE = 73; // spec: lines SHOULD NOT be longer than 75 octets

function fold(line: string): string[] {
  if (line.length <= MAX_LINE) return [line];
  const out: string[] = [line.slice(0, MAX_LINE)];
  let rest = line.slice(MAX_LINE);
  while (rest.length > MAX_LINE - 1) {
    out.push(" " + rest.slice(0, MAX_LINE - 1));
    rest = rest.slice(MAX_LINE - 1);
  }
  if (rest) out.push(" " + rest);
  return out;
}

function esc(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function dateOnly(iso: string): string {
  return iso.replaceAll("-", "");
}

function stamp(): string {
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}` +
    `T${p(now.getUTCHours())}${p(now.getUTCMinutes())}${p(now.getUTCSeconds())}Z`
  );
}

export function buildIcs(input: {
  jadual: Jadual;
  temujanji: Temujanji | null;
  tarikhMula: string;
  lang: Lang;
}): string {
  const { jadual, temujanji, tarikhMula, lang } = input;
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//UbatKu//Medication Assistant//EN",
    "CALSCALE:GREGORIAN",
  ];

  // Daily medication reminder (all-day, recurring)
  const summary =
    lang === "bm"
      ? "UbatKu — peringatan ubat harian"
      : "UbatKu — daily medication reminder";
  const description =
    jadual.ringkasan ||
    jadual.jadualHarian.map((s) => `${s.slot}: ${s.peringatan}`).join("\n");

  lines.push(
    "BEGIN:VEVENT",
    `UID:ubatku-schedule-${dateOnly(tarikhMula)}@ubatku`,
    `DTSTAMP:${stamp()}`,
    `DTSTART;VALUE=DATE:${dateOnly(tarikhMula)}`,
    "RRULE:FREQ=DAILY",
    `SUMMARY:${esc(summary)}`,
    `DESCRIPTION:${esc(description)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT30M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(summary)}`,
    "END:VALARM",
    "END:VEVENT",
  );

  // Clinic appointment
  if (temujanji?.tarikh) {
    const start = dateOnly(temujanji.tarikh);
    const time = (temujanji.masa ?? "").replace(":", "");
    const dtstart = time
      ? `DTSTART:${start}T${time}00`
      : `DTSTART;VALUE=DATE:${start}`;
    const title =
      lang === "bm"
        ? `Temujanji klinik${temujanji.klinik ? ` — ${temujanji.klinik}` : ""}`
        : `Clinic appointment${temujanji.klinik ? ` — ${temujanji.klinik}` : ""}`;
    const details = [temujanji.doktor, temujanji.nota].filter(Boolean).join(" • ");
    lines.push(
      "BEGIN:VEVENT",
      `UID:ubatku-temujanji-${start}@ubatku`,
      `DTSTAMP:${stamp()}`,
      dtstart,
      time ? `DTEND:${start}T${time}00` : `DTEND;VALUE=DATE:${start}`,
      `SUMMARY:${esc(title)}`,
      details ? `DESCRIPTION:${esc(details)}` : "DESCRIPTION:",
      "BEGIN:VALARM",
      "TRIGGER:-PT2H",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(title)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.flatMap(fold).join("\r\n") + "\r\n";
}

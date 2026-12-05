// UbatKu — display date helpers. Storage/API stays ISO (YYYY-MM-DD) because the
// date input, calendar matching and .ics export require it; user-facing text is
// always shown in the Malaysian DD-MM-YYYY format.
export function formatTarikh(tarikh: string | null | undefined): string {
  if (!tarikh) return "";
  const iso = tarikh.trim();
  // "2026-12-03" → "03-12-2026"; already DD-MM-YYYY passes through.
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  const d = iso.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (d) return iso;
  return iso;
}

/** Local calendar day (YYYY-MM-DD). Never use the UTC date for a MYT day. */
export function localDateIso(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * Check-off time from Pengambilan.diambilPada. This is when the user marked
 * the slot, not when the medicine was swallowed. Displayed in device-local
 * time with one shared format so daily/weekly/WhatsApp agree.
 */
export function formatMasaDiambil(iso: string, lang: "bm" | "en"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "bm" ? "ms-MY" : "en-MY", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

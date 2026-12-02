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

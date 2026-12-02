"use client";

// UbatKu — in-app medicine calendar (no .ics import needed — elderly-friendly).
// Daily recurring schedule shown on every day; the clinic appointment day is
// highlighted. Tap a day to see that day's full schedule.
import { useCallback, useEffect, useMemo, useState } from "react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { NavBar } from "@/components/nav-bar";
import { TemujanjiForm } from "@/components/temujanji-form";
import { formatTarikh } from "@/lib/format";
import { inputCls } from "@/lib/ui";
import type { Rekod } from "@/shared/types";

function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function KalendarClient() {
  const { t } = useLang();
  const [rekods, setRekods] = useState<Rekod[] | null>(null);
  const [rekodId, setRekodId] = useState<string | null>(null);
  const [cursor, setCursor] = useState(() => new Date()); // first of displayed month
  const [selectedDay, setSelectedDay] = useState<string>(isoDate(new Date()));
  const [showTemujanji, setShowTemujanji] = useState(false);

  const load = useCallback(() => {
    fetch("/api/rekod")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: Rekod[]) => {
        setRekods(Array.isArray(data) ? data : []);
        if (data.length > 0) setRekodId((prev) => prev ?? data[0].id);
      })
      .catch(() => setRekods([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rekod = useMemo(
    () => rekods?.find((r) => r.id === rekodId) ?? null,
    [rekods, rekodId],
  );

  const dayPerMonth = useMemo(() => {
    // Sunday-first grid for the month in `cursor`.
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay(); // 0 = Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = Array.from(
      { length: startOffset },
      () => null,
    );
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [cursor]);

  const ubatPerDay = rekod
    ? rekod.jadual.jadualHarian.reduce((sum, s) => sum + s.ubat.length, 0)
    : 0;

  const temujanji = rekod?.extraction.temujanji ?? null;
  const selectedDate = new Date(selectedDay + "T00:00:00");
  const isToday = selectedDay === isoDate(new Date());

  return (
    <div className="flex min-h-screen flex-col bg-teal-50 pb-20">
      <header className="flex items-center justify-between border-b border-teal-200 bg-white px-5 py-3 print:hidden">
        <h1 className="font-display text-xl font-bold text-teal-900">
          📅 {t.kalendarTitle}
        </h1>
        <LangToggle />
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-6">
        {rekods === null ? (
          <p className="text-teal-800">…</p>
        ) : rekods.length === 0 || !rekod ? (
          <p className="rounded-xl border border-teal-200 bg-white p-4 text-teal-900">
            {t.tiadaRekodKalendar}
          </p>
        ) : (
          <>
            {rekods.length > 1 && (
              <div className="mb-4">
                <label
                  className="mb-1 block text-sm font-medium text-teal-900"
                  htmlFor="pesakit"
                >
                  {t.pilihPesakit}
                </label>
                <select
                  id="pesakit"
                  className={inputCls}
                  value={rekodId ?? ""}
                  onChange={(e) => setRekodId(e.target.value)}
                >
                  {rekods.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nama}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowTemujanji(true)}
              className="mb-4 w-full rounded-xl bg-amber-500 px-5 py-3 text-base font-semibold text-white hover:bg-amber-600"
            >
              {t.temujanjiBtn}
            </button>

            {/* Month header */}
            <div className="mb-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  setCursor(
                    new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1),
                  )
                }
                className="rounded-lg border border-teal-300 bg-white px-4 py-2 text-lg font-bold text-teal-800"
                aria-label="Previous month"
              >
                ‹
              </button>
              <h2 className="text-lg font-bold text-teal-900">
                {t.months[cursor.getMonth()]} {cursor.getFullYear()}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setCursor(
                    new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1),
                  )
                }
                className="rounded-lg border border-teal-300 bg-white px-4 py-2 text-lg font-bold text-teal-800"
                aria-label="Next month"
              >
                ›
              </button>
            </div>

            {/* Weekday labels */}
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-gray-500">
              {t.daysShort.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>

            {/* Days */}
            <div className="tabular-nums mt-1 grid grid-cols-7 gap-1">
              {dayPerMonth.map((d, i) => {
                if (!d) return <span key={`empty-${i}`} />;
                const iso = isoDate(d);
                const today = iso === isoDate(new Date());
                const selected = iso === selectedDay;
                const hasTemujanji = temujanji?.tarikh === iso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedDay(iso)}
                    className={`flex min-h-[52px] flex-col items-center justify-center rounded-lg border text-sm ${
                      selected
                        ? "border-teal-600 bg-teal-600 text-white"
                        : today
                          ? "border-teal-400 bg-teal-100 text-teal-900"
                          : "border-teal-200 bg-white text-gray-800"
                    }`}
                  >
                    <span className="font-semibold">{d.getDate()}</span>
                    <span className="text-[11px] leading-tight">
                      {hasTemujanji ? "📅" : ubatPerDay > 0 ? "💊" : ""}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected day schedule */}
            <section className="mt-6 rounded-2xl border border-teal-200 bg-white p-5">
              <h3 className="tabular-nums font-display text-lg font-bold text-teal-900">
                {isToday ? "⭐ " : ""}
                {selectedDate.getDate()} {t.months[selectedDate.getMonth()]}{" "}
                {selectedDate.getFullYear()}
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                {ubatPerDay > 0
                  ? `💊 ${ubatPerDay} ${t.medicine.toLowerCase()} · ${t.setiapHari}`
                  : "—"}
              </p>

              {hasTemujanjiOn(selectedDay, temujanji) && (
                <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
                  <p className="text-sm font-semibold text-amber-900">
                    {t.temujanjiHariIni}
                  </p>
                  <p className="text-sm text-amber-800">
                    {temujanji?.masa ? `${temujanji.masa} · ` : ""}
                    {formatTarikh(temujanji?.tarikh)} · {temujanji?.klinik}
                    {temujanji?.doktor ? ` (${temujanji.doktor})` : ""}
                  </p>
                  <p className="mt-1 text-xs font-medium text-amber-700">
                    {t.jumpaDoktor}
                  </p>
                </div>
              )}

              <ol className="mt-4 space-y-3">
                {rekod.jadual.jadualHarian.map((slot, i) => (
                  <li key={i} className="rounded-lg bg-teal-50 p-3">
                    <p className="text-base font-bold text-teal-900">
                      {slot.slot}
                      <span className="ml-2 text-xs font-normal text-gray-600">
                        {slot.waktuCadangan}
                      </span>
                    </p>
                    <ul className="mt-1 space-y-1">
                      {slot.ubat.map((u) => (
                        <li key={u.id} className="text-sm text-gray-800">
                          • {u.namaLabel} — {u.dos}
                          {u.warnaBentuk ? ` (${u.warnaBentuk})` : ""}
                        </li>
                      ))}
                    </ul>
                    {slot.peringatan && (
                      <p className="mt-1 text-sm text-teal-800">
                        ✅ {slot.peringatan}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}
      </main>

      {showTemujanji && rekod && (
        <TemujanjiForm
          rekod={rekod}
          onDone={() => {
            setShowTemujanji(false);
            load();
          }}
        />
      )}

      <NavBar />
    </div>
  );
}

function hasTemujanjiOn(
  day: string,
  temujanji: { tarikh: string } | null,
): boolean {
  return temujanji?.tarikh === day;
}

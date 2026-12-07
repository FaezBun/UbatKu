"use client";

// UbatKu — in-app medicine calendar (no .ics import needed — elderly-friendly).
// FE-06: loading/error/empty states are distinct (an API failure is never
// shown as "no records"); the patient context is always visible; day buttons
// carry full date + appointment accessible names, aria-pressed selection and
// a non-colour cue; the appointment banner is honest about "today"; slots are
// sorted/localised like the schedule view; and duration information is shown
// as label data with an honesty note — never as calendar recurrence.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calendar, CircleCheck, Pill, Star } from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { RecordSelect } from "@/components/record-select";
import { RoutineCueField } from "@/components/routine-cue-field";
import { StreakBadge } from "@/components/streak-badge";
import { TemujanjiForm } from "@/components/temujanji-form";
import { formatTarikh } from "@/lib/format";
import { CALENDAR_CONTEXT_KEY } from "@/lib/calendar-nav";
import { cardCls, labelCls } from "@/lib/ui";
import { SLOT_ORDER } from "@/lib/whatsapp";
import type { PengambilanListResponse, Rekod } from "@/shared/types";

function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function slotRank(slot: string): number {
  const i = SLOT_ORDER.indexOf(slot);
  return i === -1 ? 99 : i;
}

export function KalendarClient({
  initialRekodId = null,
  initialTarikh = null,
}: {
  initialRekodId?: string | null;
  initialTarikh?: string | null;
}) {
  const { t } = useLang();
  const [rekods, setRekods] = useState<Rekod[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [rekodId, setRekodId] = useState<string | null>(initialRekodId);
  const [contextMissing, setContextMissing] = useState(false);
  const [cursor, setCursor] = useState(() => {
    const d = initialTarikh
      ? new Date(initialTarikh + "T00:00:00")
      : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string>(
    initialTarikh ?? isoDate(new Date()),
  );
  const [showTemujanji, setShowTemujanji] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const initialContextChecked = useRef(false);
  const appliedInitialRekod = useRef<string | null>(null);
  const appliedInitialTarikh = useRef<string | null>(null);

  // Keep the URL in step with the selected record/day without forcing a
  // server navigation (native history is supported by the App Router docs).
  const syncUrl = (id: string | null, day: string) => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (id) params.set("rekod", id);
      else params.delete("rekod");
      params.set("tarikh", day);
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}?${params.toString()}`,
      );
    } catch {
      // URL sync is best-effort; selection state still works.
    }
  };

  // A new schedule -> Calendar navigation can reuse this preserved page.
  // Adopt the new incoming record context instead of keeping the old one.
  useEffect(() => {
    if (!initialRekodId || appliedInitialRekod.current === initialRekodId)
      return;
    appliedInitialRekod.current = initialRekodId;
    setRekodId(initialRekodId);
    setContextMissing(false);
    initialContextChecked.current = false;
  }, [initialRekodId]);

  // "View in calendar" passes the appointment date; open that month/day.
  // Apply a genuinely new query only — Activity reveals must not reset the
  // record/day the user selected later.
  useEffect(() => {
    if (
      !initialTarikh ||
      !/^\d{4}-\d{2}-\d{2}$/.test(initialTarikh) ||
      appliedInitialTarikh.current === initialTarikh
    )
      return;
    appliedInitialTarikh.current = initialTarikh;
    const d = new Date(initialTarikh + "T00:00:00");
    if (Number.isNaN(d.getTime())) return;
    setSelectedDay(initialTarikh);
    setCursor(new Date(d.getFullYear(), d.getMonth(), 1));
  }, [initialTarikh]);

  // One-shot context from an explicit "View in calendar" / nav tap. The
  // component is preserved by Activity, so the URL props alone cannot tell a
  // reveal from a fresh navigation with the same values. The flags above only
  // cover new prop values; this consumes the navigation identity once.
  useEffect(() => {
    let context: { rekodId?: unknown; tarikh?: unknown } | null = null;
    try {
      const raw = window.sessionStorage.getItem(CALENDAR_CONTEXT_KEY);
      if (!raw) return;
      window.sessionStorage.removeItem(CALENDAR_CONTEXT_KEY);
      context = JSON.parse(raw) as { rekodId?: unknown; tarikh?: unknown };
    } catch {
      return;
    }
    if (typeof context?.rekodId === "string" && context.rekodId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRekodId(context.rekodId);
      setContextMissing(false);
      initialContextChecked.current = false;
    }
    if (
      typeof context?.tarikh === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(context.tarikh)
    ) {
      const d = new Date(context.tarikh + "T00:00:00");
      if (!Number.isNaN(d.getTime())) {
        setSelectedDay(context.tarikh);
        setCursor(new Date(d.getFullYear(), d.getMonth(), 1));
      }
    }
  }, []);

  // "Sudah Makan ✓" — day → set of taken slot names + current streak.
  const [takenByDay, setTakenByDay] = useState<Record<string, Set<string>>>({});
  const [streak, setStreak] = useState(0);
  const pengambilanToken = useRef(0);

  // Patient context reset only: never show the previous patient's check-offs
  // or streak while the new patient's data is loading. The streak/check-off
  // calculations themselves are untouched.
  useEffect(() => {
    setTakenByDay({});
    setStreak(0);
  }, [rekodId]);

  const loadPengambilan = useCallback(async () => {
    const token = ++pengambilanToken.current;
    if (!rekodId) {
      setTakenByDay({});
      setStreak(0);
      return;
    }
    try {
      const r = await fetch(`/api/rekod/${rekodId}/pengambilan`);
      if (!r.ok || token !== pengambilanToken.current) return;
      const data = (await r.json()) as PengambilanListResponse;
      if (token !== pengambilanToken.current) return;
      const map: Record<string, Set<string>> = {};
      for (const p of data.pengambilan) {
        const set = map[p.tarikh] ?? new Set<string>();
        set.add(p.slot);
        map[p.tarikh] = set;
      }
      setTakenByDay(map);
      setStreak(data.streak);
    } catch {
      // check-off marks are best-effort on load
    }
  }, [rekodId]);

  useEffect(() => {
    loadPengambilan();
  }, [loadPengambilan]);

  const load = useCallback(() => {
    fetch("/api/rekod")
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        return (await r.json()) as Rekod[];
      })
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        setRekods(list);
        // Clear the error only on success: while a retry is in flight the
        // banner stays up instead of flashing a false "no records" state.
        setLoadFailed(false);
        setRekodId((prev) => {
          // Keep the current selection only if the record still exists.
          if (prev && list.some((r) => r.id === prev)) return prev;
          if (initialRekodId && list.some((r) => r.id === initialRekodId)) {
            return initialRekodId;
          }
          return list[0]?.id ?? null;
        });
        if (!initialContextChecked.current) {
          initialContextChecked.current = true;
          if (initialRekodId && !list.some((r) => r.id === initialRekodId)) {
            setContextMissing(true);
          }
        }
      })
      .catch(() => {
        // A network/API failure is an ERROR state — never a fake "no records".
        setRekods([]);
        setLoadFailed(true);
      });
  }, [initialRekodId]);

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

  const slots = useMemo(
    () =>
      rekod
        ? [...rekod.jadual.jadualHarian].sort(
            (a, b) => slotRank(a.slot) - slotRank(b.slot),
          )
        : [],
    [rekod],
  );
  const ubatPerDay = slots.reduce((sum, s) => sum + s.ubat.length, 0);

  const temujanji = rekod?.extraction.temujanji ?? null;
  const selectedDate = new Date(selectedDay + "T00:00:00");
  const isToday = selectedDay === isoDate(new Date());
  const hasAppointmentSelected = temujanji?.tarikh === selectedDay;
  const appointmentPast = Boolean(
    temujanji?.tarikh && temujanji.tarikh < isoDate(new Date()),
  );

  // Month and day must never disagree: changing month selects the same
  // day-of-month (clamped) in the new month, so the heading and the visible
  // selection always describe the same date.
  const changeMonth = (delta: number) => {
    const nextMonth = new Date(
      cursor.getFullYear(),
      cursor.getMonth() + delta,
      1,
    );
    const lastDay = new Date(
      nextMonth.getFullYear(),
      nextMonth.getMonth() + 1,
      0,
    ).getDate();
    const day = Math.min(selectedDate.getDate(), lastDay);
    const nextDay = new Date(
      nextMonth.getFullYear(),
      nextMonth.getMonth(),
      day,
    );
    setCursor(nextMonth);
    setSelectedDay(isoDate(nextDay));
    syncUrl(rekodId, isoDate(nextDay));
  };

  const selectDay = (iso: string) => {
    setSelectedDay(iso);
    syncUrl(rekodId, iso);
  };

  const selectRekod = (id: string) => {
    setRekodId(id);
    setContextMissing(false);
    syncUrl(id, selectedDay);
  };

  // Same-name records are distinguishable by appointment date/time or, when
  // there is no appointment, the update date and time.
  const optionLabel = (r: Rekod) => {
    const when = r.extraction.temujanji;
    if (when?.tarikh) {
      return `${r.nama} · ${formatTarikh(when.tarikh)}${when.masa ? ` ${when.masa}` : ""}`;
    }
    const updated = new Date(r.updatedAt);
    const time = Number.isNaN(updated.getTime())
      ? ""
      : ` ${updated.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}`;
    return `${r.nama} · ${formatTarikh(r.updatedAt.slice(0, 10))}${time}`;
  };

  // Label durations come straight from extraction items — shown as label
  // information only; the calendar repeats daily regardless (BE-06).
  const durations = (rekod?.extraction.items ?? [])
    .filter((u) => u.tempoh && u.tempoh.trim())
    .map((u) => ({ nama: u.namaLabel, tempoh: u.tempoh!.trim() }));

  return (
    <div className="flex min-h-screen flex-col pb-[calc(6rem_+_env(safe-area-inset-bottom))]">
      <header className="flex flex-wrap items-center justify-between gap-y-2 border-b-2 border-teal-900/15 bg-white/80 backdrop-blur px-5 py-3 print:hidden">
        <h1 className="font-display flex min-w-0 items-center gap-2 text-xl font-bold text-teal-900">
          <Calendar
            className="h-6 w-6 text-teal-700"
            strokeWidth={2.5}
            aria-hidden
          />{" "}
          {t.kalendarTitle}
        </h1>
        <LangToggle />
      </header>

      {/* Slightly tighter side padding below md so the 7-column day grid
          keeps ≥40px-wide cells at 320px (legibility target for older
          adults); desktop keeps the shared page margin. */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-6 max-md:px-3.5">
        {rekods === null ? (
          <p role="status" aria-live="polite" className="text-lg text-teal-800">
            {t.loadingJadual}
          </p>
        ) : loadFailed ? (
          <div className="rounded-xl border-2 border-red-400 bg-red-50 p-4">
            <p role="alert" className="text-lg text-red-800">
              {t.muatGagal}
            </p>
            <button
              type="button"
              onClick={load}
              className="mt-3 min-h-[44px] rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              {t.cubaLagi}
            </button>
          </div>
        ) : rekods.length === 0 ? (
          <div className={`${cardCls} space-y-4`}>
            <h2 className="font-display text-lg font-bold text-teal-900">
              {t.emptyCalendarAdd}
            </h2>
            <p className="text-lg text-teal-900">{t.tiadaRekodKalendar}</p>
            <p className="text-base text-gray-700">{t.emptyCalendarHint}</p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/scan"
                className="min-h-[44px] rounded-xl border-2 border-teal-800 bg-teal-700 px-5 py-3 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.scanCta}
              </Link>
              <Link
                href="/scan?manual=1"
                className="min-h-[44px] rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.isiManual}
              </Link>
            </div>
          </div>
        ) : !rekod ? (
          <p role="status" aria-live="polite" className="text-lg text-teal-800">
            {t.loadingJadual}
          </p>
        ) : (
          <>
            {/* Patient context is always visible — select when there are
                several records, static label for one. */}
            <div className="mb-4">
              {contextMissing && (
                <p
                  role="status"
                  className="mb-3 rounded-lg border-2 border-amber-600 bg-amber-50 p-3 text-base font-medium text-amber-900"
                >
                  {t.recordMissing}
                </p>
              )}
              {rekods.length > 1 ? (
                <>
                  <label className={labelCls} htmlFor="pesakit">
                    {t.pilihPesakit}
                  </label>
                  <RecordSelect
                    id="pesakit"
                    label={t.pilihPesakit}
                    value={rekodId ?? ""}
                    options={rekods.map((r) => ({
                      id: r.id,
                      label: optionLabel(r),
                    }))}
                    onChange={selectRekod}
                  />
                </>
              ) : (
                <p className="text-lg font-semibold text-teal-900">
                  {t.pilihPesakit}: {rekod.nama}
                </p>
              )}
            </div>

            {saveStatus && (
              <p
                role="status"
                className="mb-3 rounded-lg border-2 border-teal-700 bg-teal-50 p-3 text-base font-semibold text-teal-900"
              >
                {saveStatus}
              </p>
            )}

            {/* Month header — a 1fr/auto/1fr grid keeps the month title
                visually centred while the next-month chevron (and, when a
                streak exists, the circular streak badge right beside it)
                sits in the right column. */}
            <div className="mb-3 grid grid-cols-[1fr_auto_1fr] items-center gap-1">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => changeMonth(-1)}
                  className="flex h-12 w-12 items-center justify-center rounded-lg text-2xl font-bold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                  aria-label={t.prevMonth}
                >
                  ‹
                </button>
              </div>
              <h2
                aria-live="polite"
                className="min-w-0 px-1 text-center text-base font-bold leading-tight text-teal-900 sm:text-lg"
              >
                {t.months[cursor.getMonth()]} {cursor.getFullYear()}
              </h2>
              <div className="flex min-w-0 items-center justify-start gap-1.5">
                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  className="flex h-12 w-12 items-center justify-center rounded-lg text-2xl font-bold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                  aria-label={t.nextMonth}
                >
                  ›
                </button>
                {streak > 0 && (
                  <StreakBadge
                    streak={streak}
                    label={`${streak} ${t.streakHari}`}
                  />
                )}
              </div>
            </div>

            {/* Weekday labels */}
            <div className="grid grid-cols-7 gap-0.5 text-center text-sm font-semibold text-gray-600 sm:gap-1">
              {t.daysShort.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>

            {/* Days — each button's accessible name is the full date plus
                appointment/today status (icons are decorative); selection is
                aria-pressed AND a bold/thick-border cue, not colour alone. */}
            <div className="tabular-nums mt-1 grid grid-cols-7 gap-0.5 sm:gap-1">
              {dayPerMonth.map((d, i) => {
                if (!d) return <span key={`empty-${i}`} />;
                const iso = isoDate(d);
                const today = iso === isoDate(new Date());
                const selected = iso === selectedDay;
                const hasTemujanji = temujanji?.tarikh === iso;
                const dayComplete =
                  slots.length > 0 &&
                  (takenByDay[iso]
                    ? slots.every((s) => takenByDay[iso].has(s.slot))
                    : false);
                const dayName = `${t.daysLong[d.getDay()]}, ${d.getDate()} ${t.months[d.getMonth()]} ${d.getFullYear()}${hasTemujanji ? `, ${t.temuKlinik}` : ""}${today ? `, ${t.hariIniKata}` : ""}`;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => selectDay(iso)}
                    aria-label={dayName}
                    aria-pressed={selected}
                    aria-current={today ? "date" : undefined}
                    className={`flex min-h-[52px] flex-col items-center justify-center rounded-lg border text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 ${
                      selected
                        ? "border-[3px] border-teal-900 bg-teal-800 font-bold text-white"
                        : hasTemujanji
                          ? "border-2 border-amber-600 bg-amber-200 font-bold text-amber-950"
                          : today
                            ? "border-[3px] border-teal-700 bg-teal-100 font-bold text-teal-900"
                            : "border-2 border-teal-800/20 bg-white text-gray-800"
                    }`}
                  >
                    <span className="text-lg font-semibold leading-none">
                      {d.getDate()}
                    </span>
                    <span className="mt-0.5 text-xs leading-tight">
                      {dayComplete ? (
                        <CircleCheck
                          className="mx-auto h-3.5 w-3.5 text-green-700"
                          strokeWidth={2.5}
                          aria-hidden
                        />
                      ) : hasTemujanji ? (
                        <Calendar
                          className="mx-auto h-3.5 w-3.5"
                          strokeWidth={2.5}
                          aria-hidden
                        />
                      ) : ubatPerDay > 0 ? (
                        <Pill
                          className="mx-auto h-3.5 w-3.5"
                          strokeWidth={2.5}
                          aria-hidden
                        />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Appointment — between the calendar grid and the day details.
                The button label reflects add vs edit; a persistent summary
                keeps an appointment in another month discoverable. */}
            <button
              type="button"
              onClick={() => setShowTemujanji(true)}
              className="mt-4 w-full rounded-xl border-2 border-amber-700 bg-amber-400 px-5 py-3 text-base font-semibold text-amber-950 shadow-[3px_3px_0_0_rgba(120,53,15,0.35)] transition-transform hover:bg-amber-300 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
            >
              <Calendar
                className="mr-2 inline h-5 w-5"
                strokeWidth={2.5}
                aria-hidden
              />
              {temujanji ? t.suntingTemujanji : t.tambahTemujanji}
            </button>
            {temujanji?.tarikh && (
              <p className="tabular-nums mt-2 text-lg font-medium leading-relaxed text-amber-900">
                {[
                  formatTarikh(temujanji.tarikh),
                  temujanji.masa,
                  temujanji.klinik,
                  temujanji.doktor,
                  temujanji.nota,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}

            {/* Selected day schedule */}
            <section className={`${cardCls} mt-6`}>
              <h3
                aria-live="polite"
                className="tabular-nums font-display flex flex-wrap items-center gap-1 text-lg font-bold text-teal-900"
              >
                {isToday ? (
                  <Star
                    className="h-5 w-5 fill-amber-400 text-amber-500"
                    aria-hidden
                  />
                ) : null}
                {selectedDate.getDate()} {t.months[selectedDate.getMonth()]}{" "}
                {selectedDate.getFullYear()}
              </h3>
              <p className="mt-1 flex items-center gap-1 text-base text-gray-600">
                {ubatPerDay > 0 ? (
                  <>
                    <Pill className="h-4 w-4 text-teal-700" aria-hidden />
                    <span className="tabular-nums">
                      {ubatPerDay}{" "}
                      {ubatPerDay === 1 ? t.dosSehariSatu : t.dosSehari} ·{" "}
                      {t.setiapHari}
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </p>

              {hasAppointmentSelected && (
                <div className="mt-3 rounded-lg border-2 border-amber-600 bg-amber-200 p-3 shadow-[3px_3px_0_0_rgba(120,53,15,0.25)]">
                  <p className="flex min-w-0 items-center gap-2 text-base font-bold text-amber-900">
                    <Calendar
                      className="h-5 w-5 shrink-0 text-amber-800"
                      strokeWidth={2.5}
                      aria-hidden
                    />
                    {appointmentPast
                      ? `${t.temuKlinikTitle} · ${t.temuSudahLepas}`
                      : isToday
                        ? t.temujanjiHariIni
                        : t.temuKlinikTitle}
                  </p>
                  <p className="tabular-nums mt-1 text-base font-medium text-amber-900">
                    {[
                      temujanji?.masa,
                      formatTarikh(temujanji?.tarikh),
                      temujanji?.klinik,
                      temujanji?.doktor,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {/* Nota on its own line — it can be long free text and
                      must stay readable apart from the metadata line. */}
                  {temujanji?.nota && (
                    <p className="mt-1 text-base text-amber-900">
                      {temujanji.nota}
                    </p>
                  )}
                  {!appointmentPast && (
                    <p className="mt-1 text-sm font-semibold text-amber-800">
                      {t.jumpaDoktor}
                    </p>
                  )}
                </div>
              )}

              {slots.length === 0 ? (
                <p className="mt-3 text-base text-teal-900">
                  {temujanji?.tarikh ? t.appointmentOnlyNote : t.tiadaUbat}
                </p>
              ) : (
                <ol className="mt-4 space-y-3">
                  {slots.map((slot, i) => (
                    <li
                      key={i}
                      className="rounded-lg border-2 border-teal-800/20 bg-teal-50 p-3"
                    >
                      <p className="text-base font-bold text-teal-900">
                        {t.slots[slot.slot.toLowerCase()] ?? slot.slot}
                        {slot.waktuCadangan && (
                          <span className="ml-2 text-sm font-normal text-gray-600">
                            {slot.waktuCadangan}
                          </span>
                        )}
                      </p>
                      <RoutineCueField
                        rekodId={rekod.id}
                        slot={slot.slot}
                        cue={rekod.rutin?.[slot.slot] ?? null}
                        editable={false}
                      />
                      <ul className="mt-1 space-y-1">
                        {slot.ubat.map((u) => (
                          <li key={u.id} className="text-lg text-gray-800">
                            • {u.namaLabel} — {u.dos}
                            {u.warnaBentuk ? ` (${u.warnaBentuk})` : ""}
                          </li>
                        ))}
                      </ul>
                      {slot.peringatan && (
                        <p className="mt-1 flex items-start gap-1.5 text-base text-teal-800">
                          <CircleCheck
                            className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
                            aria-hidden
                          />
                          <span>{slot.peringatan}</span>
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}

              {/* Duration honesty (FE-06 / BE-06): durations are LABEL
                  information; the calendar repeats daily and no end date is
                  claimed. */}
              <div className="mt-4 rounded-lg border-2 border-teal-800/30 bg-teal-50/60 p-3">
                <p className="text-sm font-semibold text-teal-900">
                  {t.tempohNota}
                </p>
                {durations.length > 0 && (
                  <p className="mt-1 text-sm text-gray-700">
                    <span className="font-semibold">{t.tempohDariLabel}:</span>{" "}
                    {durations
                      .map((d) => `${d.nama} — ${d.tempoh}`)
                      .join(" · ")}
                  </p>
                )}
              </div>
            </section>
          </>
        )}
      </main>

      {showTemujanji && rekod && (
        <TemujanjiForm
          rekod={rekod}
          initialTarikh={selectedDay}
          onClose={() => setShowTemujanji(false)}
          onSaved={(savedTarikh) => {
            setShowTemujanji(false);
            setSaveStatus(savedTarikh ? t.temuDisimpan : t.temuDibuang);
            if (savedTarikh) {
              // Show the change: jump to the saved appointment's month/day.
              setSelectedDay(savedTarikh);
              const d = new Date(savedTarikh + "T00:00:00");
              setCursor(new Date(d.getFullYear(), d.getMonth(), 1));
              syncUrl(rekodId, savedTarikh);
            }
            load();
          }}
        />
      )}
    </div>
  );
}

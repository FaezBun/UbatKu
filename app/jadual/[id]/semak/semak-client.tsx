"use client";

// UbatKu — weekly checklist with digital slot ticks + A4 print. Ticks use the
// existing slot-level Pengambilan API (the same record as "Sudah Makan"), so
// one tick covers every medicine in that time slot for that day. Medicine
// rows come from the confirmed record; names and instructions are shown
// exactly as recorded, never matched by name or invented.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { ArrowLeft, Check, History, Printer } from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LatestCheckinDialog } from "@/components/latest-checkin-dialog";
import { formatTarikh, formatMasaDiambil, localDateIso } from "@/lib/format";
import { cardCls } from "@/lib/ui";
import { SLOT_ORDER } from "@/lib/whatsapp";
import type {
  Pengambilan,
  PengambilanListResponse,
  Rekod,
} from "@/shared/types";

function slotRank(slot: string): number {
  const i = SLOT_ORDER.indexOf(slot);
  return i === -1 ? 99 : i;
}

/** Monday → Sunday for the given local day (defaults to today). */
function currentWeek(base: Date = new Date()): Date[] {
  const monday = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() - ((base.getDay() + 6) % 7),
  );
  return Array.from(
    { length: 7 },
    (_, i) =>
      new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i),
  );
}

export function SemakClient({ id }: { id: string }) {
  const { lang, t } = useLang();
  const [rekod, setRekod] = useState<Rekod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadErrorKind, setLoadErrorKind] = useState<
    "expired" | "notfound" | "failed" | null
  >(null);
  const [taken, setTaken] = useState<Record<string, Pengambilan>>({});
  const [weekLoaded, setWeekLoaded] = useState(false);
  const [weekErrorKind, setWeekErrorKind] = useState<
    "expired" | "notfound" | "failed" | null
  >(null);
  const [weekError, setWeekError] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const [today, setToday] = useState(() => localDateIso());
  const [weekReloadNonce, setWeekReloadNonce] = useState(0);
  const [confirmUntick, setConfirmUntick] = useState<{
    slot: string;
    dayIso: string;
  } | null>(null);
  const [latestSlot, setLatestSlot] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const todayRef = useRef<HTMLTableCellElement | null>(null);
  const stickyRef = useRef<HTMLTableCellElement | null>(null);
  const busyRef = useRef(false);
  const pendingReloadRef = useRef(false);
  const weekTokenRef = useRef(0);
  const currentDayRef = useRef(today);
  const currentIdRef = useRef(id);
  const tRef = useRef(t);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    currentDayRef.current = today;
  }, [today]);

  useEffect(() => {
    currentIdRef.current = id;
  }, [id]);

  const fetchWeek = useCallback(async (): Promise<
    | { ok: true; taken: Record<string, Pengambilan> }
    | { ok: false; kind: "expired" | "notfound" | "failed" }
  > => {
    try {
      const week = currentWeek(new Date(`${today}T00:00:00`));
      const from = localDateIso(week[0]);
      const to = localDateIso(week[6]);
      const r = await fetch(
        `/api/rekod/${id}/pengambilan?dari=${from}&hingga=${to}`,
      );
      if (r.status === 401) return { ok: false, kind: "expired" };
      if (r.status === 404) return { ok: false, kind: "notfound" };
      if (!r.ok) return { ok: false, kind: "failed" };
      const data = (await r.json()) as PengambilanListResponse;
      const map: Record<string, Pengambilan> = {};
      for (const p of data.pengambilan) map[`${p.slot}|${p.tarikh}`] = p;
      return { ok: true, taken: map };
    } catch {
      return { ok: false, kind: "failed" };
    }
  }, [id, today]);

  const loadWeek = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (busyRef.current) {
        pendingReloadRef.current = true;
        return;
      }
      const token = ++weekTokenRef.current;
      if (!opts?.silent) {
        setWeekLoaded(false);
        setWeekError(null);
        setWeekErrorKind(null);
        setTaken({});
      }
      const result = await fetchWeek();
      if (token !== weekTokenRef.current) return;
      if (result.ok) {
        setTaken(result.taken);
        setWeekLoaded(true);
        setWeekError(null);
        setWeekErrorKind(null);
      } else {
        setWeekLoaded(false);
        setTaken({});
        setWeekErrorKind(result.kind);
        setWeekError(
          result.kind === "expired"
            ? tRef.current.sessionTamat
            : result.kind === "notfound"
              ? tRef.current.recordNotFound
              : tRef.current.muatGagal,
        );
      }
    },
    [fetchWeek],
  );

  // A reload requested while a mutation was in flight is deferred until the
  // mutation has committed/refreshed. The nonce re-runs against the latest
  // id/day closure instead of the stale one that was skipped.
  useEffect(() => {
    if (weekReloadNonce === 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadWeek();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekReloadNonce]);

  // Next Activity can keep this page mounted; refresh on reveal and at local
  // midnight so an old week/day never remains interactive.
  useEffect(() => {
    const update = () => {
      const next = localDateIso();
      setToday((prev) => (prev === next ? prev : next));
      void loadWeek({ silent: true });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") update();
    };
    window.addEventListener("focus", update);
    window.addEventListener("pageshow", update);
    document.addEventListener("visibilitychange", onVisible);
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    );
    const timer = window.setTimeout(
      update,
      Math.max(1000, nextMidnight.getTime() - now.getTime() + 500),
    );
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("pageshow", update);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearTimeout(timer);
    };
  }, [loadWeek]);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/rekod/${id}`);
      if (r.status === 401) {
        setError(t.sessionTamat);
        setLoadErrorKind("expired");
        return;
      }
      if (r.status === 404) {
        setError(t.recordNotFound);
        setLoadErrorKind("notfound");
        return;
      }
      if (!r.ok) throw new Error("load-failed");
      setRekod((await r.json()) as Rekod);
      await loadWeek();
    } catch {
      setError(t.muatGagal);
      setLoadErrorKind("failed");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, loadWeek]);

  const retry = () => {
    setError(null);
    setLoadErrorKind(null);
    load();
  };

  // One tick covers the whole slot/day, matching the existing "Sudah Makan"
  // record. Per-medicine persistence would need a new backend contract.
  const applyToggle = async (
    slot: string,
    dayIso: string,
    desiredTaken: boolean,
  ) => {
    if (busyRef.current || !weekLoaded) return;
    const key = `${slot}|${dayIso}`;
    const current = () =>
      id === currentIdRef.current && today === currentDayRef.current;
    busyRef.current = true;
    ++weekTokenRef.current; // invalidate any reveal/midnight load already in flight
    setToggling(key);
    setWeekError(null);
    setWeekErrorKind(null);
    let refreshedFinished = false;
    let authFailed = false;
    const applyRefresh = async () => {
      const refreshToken = ++weekTokenRef.current;
      try {
        const refreshed = await fetchWeek();
        if (refreshToken !== weekTokenRef.current || !current()) return;
        if (!refreshed.ok) {
          setWeekLoaded(false);
          setTaken({});
          setWeekErrorKind(refreshed.kind);
          setWeekError(
            refreshed.kind === "expired"
              ? t.sessionTamat
              : refreshed.kind === "notfound"
                ? t.recordNotFound
                : t.muatGagal,
          );
          return;
        }
        setTaken(refreshed.taken);
        setWeekLoaded(true);
        setWeekErrorKind(null);
        if (Boolean(refreshed.taken[key]) !== desiredTaken) {
          setWeekError(t.failed);
          setWeekErrorKind("failed");
        }
      } finally {
        refreshedFinished = true;
      }
    };
    try {
      const r = await fetch(`/api/rekod/${id}/pengambilan`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slot, tarikh: dayIso }),
      });
      if (r.status === 401) {
        authFailed = true;
        if (current()) {
          setWeekError(t.sessionTamat);
          setWeekErrorKind("expired");
          setWeekLoaded(false);
        }
        return;
      }
      if (!r.ok) throw new Error("toggle-failed");
      await applyRefresh();
    } catch {
      // The POST response may have been lost after the row was committed.
      // Re-fetch the authoritative week; only report a real mismatch.
      await applyRefresh();
    } finally {
      const dayChanged =
        id !== currentIdRef.current || today !== currentDayRef.current;
      const needsReload =
        dayChanged ||
        (pendingReloadRef.current && !refreshedFinished && !authFailed);
      pendingReloadRef.current = false;
      busyRef.current = false;
      setToggling(null);
      if (needsReload) setWeekReloadNonce((n) => n + 1);
    }
  };

  const toggle = (slot: string, dayIso: string) => {
    const key = `${slot}|${dayIso}`;
    if (busyRef.current || toggling || !weekLoaded) return;
    if (taken[key]) {
      setConfirmUntick({ slot, dayIso });
      return;
    }
    void applyToggle(slot, dayIso, true);
  };

  useEffect(() => {
    // Fetch-on-mount mirrors app/jadual/[id]/jadual-client.tsx. The rule
    // treats load() as a synchronous setState call, but every setState in it
    // runs after `await fetch`; only the retry handler clears errors eagerly.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    // The week starts on Monday; on a phone the current day can be several
    // columns off-screen. Centre today's column inside the scroller once the
    // check-offs are ready, without moving the page itself.
    if (!weekLoaded || !todayRef.current || !scrollRef.current) return;
    const cell = todayRef.current.getBoundingClientRect();
    const scroller = scrollRef.current;
    if (scroller.scrollWidth <= scroller.clientWidth) return;
    const box = scroller.getBoundingClientRect();
    const sticky = stickyRef.current?.getBoundingClientRect().width ?? 0;
    const visible = scroller.clientWidth - sticky;
    const target =
      scroller.scrollLeft +
      (cell.left - box.left) -
      sticky -
      (visible - cell.width) / 2;
    scroller.scrollLeft = Math.max(0, target);
  }, [weekLoaded, rekod]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-teal-50 p-6">
        <div className="w-full max-w-lg rounded-xl border-2 border-red-400 bg-red-50 p-5">
          <p role="alert" className="text-lg text-red-800">
            {error}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {loadErrorKind === "expired" ? (
              <button
                type="button"
                onClick={() => signOut({ redirectTo: "/?mode=login" })}
                className="min-h-[44px] rounded-xl border-2 border-teal-800 bg-teal-700 px-5 py-3 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.logMasukSemula}
              </button>
            ) : loadErrorKind === "failed" ? (
              <button
                type="button"
                onClick={retry}
                className="min-h-[44px] rounded-xl border-2 border-teal-800 bg-teal-700 px-5 py-3 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.cubaLagi}
              </button>
            ) : null}
            <Link
              href="/"
              className="min-h-[44px] rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              {t.backToRecords}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!rekod) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-teal-50">
        <p role="status" aria-live="polite" className="text-lg text-teal-800">
          {t.loadingJadual}
        </p>
      </div>
    );
  }

  const slots = [...rekod.jadual.jadualHarian]
    .filter((s) => s.ubat.length > 0)
    .sort((a, b) => slotRank(a.slot) - slotRank(b.slot));
  const slotLabel = (slot: string) => t.slots[slot.toLowerCase()] ?? slot;
  const itemById = new Map(rekod.extraction.items.map((u) => [u.id, u]));
  const days = currentWeek(new Date(`${today}T00:00:00`));
  const printedIso = today;
  const todayIso = today;
  const untickTaken = confirmUntick
    ? taken[`${confirmUntick.slot}|${confirmUntick.dayIso}`]
    : undefined;

  return (
    <div className="flex min-h-screen flex-col pb-[calc(6rem_+_env(safe-area-inset-bottom))] print:min-h-0 print:pb-0">
      <header className="flex flex-wrap items-center justify-between gap-y-2 border-b-2 border-teal-900/15 bg-white/80 px-5 py-3 backdrop-blur print:hidden">
        <Link
          href={`/jadual/${id}`}
          className="inline-flex min-h-[44px] items-center gap-1 px-2 text-sm font-semibold text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} aria-hidden />
          {t.semakBack}
        </Link>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={slots.length === 0 || !weekLoaded}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border-2 border-teal-800 bg-white px-4 py-2 text-base font-semibold text-teal-900 hover:bg-teal-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <Printer className="h-5 w-5" strokeWidth={2.5} aria-hidden />
            {t.print}
          </button>
          <LangToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-5 py-6 print:max-w-none print:px-0 print:py-0">
        <div className="mb-4 print:mb-2">
          <h1 className="font-display text-2xl font-bold text-teal-900 print:text-black">
            {t.semakTitle}
          </h1>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-base text-teal-900 print:hidden">
            <p>
              <span className="font-semibold">{t.semakPatient}:</span>{" "}
              {rekod.nama}
            </p>
            <p>
              <span className="font-semibold">{t.semakPrinted}:</span>{" "}
              {formatTarikh(printedIso)}
            </p>
          </div>
          <p className="mt-1 text-base text-teal-900 print:text-black">
            {t.semakTick}
          </p>
          <p className="mt-1 text-base text-teal-900 print:hidden">
            {t.semakDigitalHint}
          </p>
          {!weekLoaded && !weekError && (
            <p
              role="status"
              aria-live="polite"
              className="mt-1 text-base text-teal-800 print:text-black"
            >
              {t.semakLoadingTicks}
            </p>
          )}
          {weekError && (
            <div
              role="alert"
              className="mt-1 flex flex-wrap items-center gap-2 text-base font-semibold text-amber-900 print:text-black"
            >
              <span>{weekError}</span>
              {weekErrorKind === "expired" ? (
                <button
                  type="button"
                  onClick={() => signOut({ redirectTo: "/?mode=login" })}
                  className="min-h-[44px] px-2 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 print:hidden"
                >
                  {t.logMasukSemula}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void loadWeek()}
                  className="min-h-[44px] px-2 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 print:hidden"
                >
                  {t.cubaLagi}
                </button>
              )}
            </div>
          )}
          {weekLoaded && slots.length > 0 && (
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-base text-teal-900 print:hidden">
              <span className="font-semibold">{t.semakToday}:</span>
              {slots.map((slot) => {
                const todayTaken = taken[`${slot.slot}|${todayIso}`];
                return (
                  <span key={slot.slot}>
                    {t.slots[slot.slot.toLowerCase()] ?? slot.slot}:{" "}
                    {todayTaken
                      ? `${t.ditandaPada} ${formatMasaDiambil(todayTaken.diambilPada, lang)}`
                      : t.belumDitanda}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {slots.length === 0 ? (
          <p className={`${cardCls} text-lg text-teal-900`}>{t.semakEmpty}</p>
        ) : (
          <div
            ref={scrollRef}
            role="region"
            aria-label={t.semakTitle}
            tabIndex={0}
            style={{ scrollPaddingLeft: "14rem" }}
            className="overflow-x-auto rounded-2xl border-2 border-teal-900/80 bg-white shadow-[4px_4px_0_0_rgba(19,78,74,0.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 print:overflow-visible print:rounded-none print:border-0 print:shadow-none"
          >
            <table className="w-full min-w-[560px] table-fixed border-collapse text-left print:min-w-0">
              <caption className="sr-only">
                {t.semakTitle} — {rekod.nama}
              </caption>
              <colgroup>
                <col style={{ width: "38%" }} />
                {days.map((d) => (
                  <col key={localDateIso(d)} style={{ width: "8.85%" }} />
                ))}
              </colgroup>
              <thead className="table-header-group">
                <tr className="hidden print:table-row">
                  <th
                    colSpan={8}
                    scope="colgroup"
                    className="border-b border-teal-900/20 px-2 py-1 text-left text-base font-semibold text-teal-900 print:border-black print:text-black"
                  >
                    {rekod.nama} · {t.semakPrinted} {formatTarikh(printedIso)}
                  </th>
                </tr>
                <tr>
                  <th
                    ref={stickyRef}
                    scope="col"
                    className="sticky left-0 z-20 border-b-2 border-teal-900/60 bg-white px-2 py-2 text-left align-bottom text-base font-bold text-teal-900 shadow-[4px_0_6px_-4px_rgba(19,78,74,0.18)] print:static print:border-black print:bg-white print:py-1 print:text-black print:shadow-none"
                  >
                    {t.semakMedicine}
                  </th>
                  {days.map((d) => {
                    const dayIso = localDateIso(d);
                    return (
                      <th
                        key={dayIso}
                        ref={dayIso === todayIso ? todayRef : undefined}
                        scope="col"
                        className="whitespace-nowrap border-b-2 border-l-2 border-teal-900/30 px-0.5 py-2 text-center align-bottom text-base font-bold text-teal-900 print:border-black print:py-1 print:text-black"
                      >
                        <span className="block">{t.daysShort[d.getDay()]}</span>
                        <span className="block font-semibold tabular-nums">
                          {d.getDate()}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              {slots.map((slot) => (
                <tbody key={slot.slot}>
                  <tr className="bg-teal-50 print:hidden">
                    <th
                      scope="rowgroup"
                      className="sticky left-0 z-10 w-[38%] border-b-2 border-teal-900/20 bg-teal-50 px-2 py-2 text-left align-middle text-base font-bold text-teal-900"
                    >
                      {slotLabel(slot.slot)}
                      {slot.waktuCadangan && (
                        <span className="sr-only">{slot.waktuCadangan}</span>
                      )}
                    </th>
                    <td
                      colSpan={days.length}
                      className="border-b-2 border-teal-900/20 bg-teal-50 py-2 pr-[12px] text-right align-middle"
                    >
                      <button
                        type="button"
                        onClick={() => setLatestSlot(slot.slot)}
                        aria-haspopup="dialog"
                        aria-label={`${t.latestCheckinTrigger}: ${t.latestCheckinOpen} — ${slotLabel(slot.slot)}`}
                        className="sticky right-[12px] z-20 inline-flex min-h-[44px] w-[120px] items-center justify-center gap-1 rounded-lg border-2 border-teal-800 bg-white px-2 py-1 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                      >
                        <History
                          className="h-4 w-4 shrink-0"
                          strokeWidth={2.5}
                          aria-hidden
                        />
                        {t.latestCheckinTrigger}
                      </button>
                    </td>
                  </tr>
                  <tr className="hidden print:table-row print:break-after-avoid">
                    <th
                      colSpan={8}
                      scope="rowgroup"
                      className="border-b-2 border-teal-900/20 bg-teal-50 px-2 py-2 text-left text-base font-bold text-teal-900 print:border-black print:bg-transparent print:py-1 print:text-black"
                    >
                      {t.slots[slot.slot.toLowerCase()] ?? slot.slot}
                      {slot.waktuCadangan && (
                        <span className="ml-2 text-sm font-semibold text-gray-700 print:text-base print:text-black">
                          {slot.waktuCadangan}
                        </span>
                      )}
                    </th>
                  </tr>
                  {slot.ubat.map((u, medIndex) => {
                    const arahan = itemById.get(u.id)?.arahan?.trim() || null;
                    return (
                      <tr key={u.id} className="break-inside-avoid">
                        <th
                          scope="row"
                          className="sticky left-0 z-10 border-b border-teal-900/15 bg-white px-2 py-2 text-left align-top text-lg font-normal text-teal-900 shadow-[4px_0_6px_-4px_rgba(19,78,74,0.12)] print:static print:border-black print:bg-white print:py-1 print:text-black print:shadow-none"
                        >
                          <span className="mb-0.5 block text-xs font-semibold uppercase tracking-wide text-teal-700 print:hidden">
                            {t.slots[slot.slot.toLowerCase()] ?? slot.slot}
                          </span>
                          <span className="block break-words font-semibold [overflow-wrap:anywhere]">
                            {u.namaLabel}
                          </span>
                          <span className="mt-0.5 block text-lg text-gray-700 print:text-black">
                            <span className="font-semibold">{u.dos}</span>
                            {u.warnaBentuk ? ` · ${u.warnaBentuk}` : ""}
                          </span>
                          {arahan && (
                            <span className="mt-0.5 block text-lg text-gray-700 print:text-black">
                              {t.recordedInstruction}: {arahan}
                            </span>
                          )}
                        </th>
                        {days.map((d) => (
                          <td
                            key={localDateIso(d)}
                            className="border-b border-l border-teal-900/15 p-0 text-center align-middle print:border-black"
                          >
                            {(() => {
                              const dayIso = localDateIso(d);
                              const key = `${slot.slot}|${dayIso}`;
                              const takenAt = taken[key];
                              const isTaken = Boolean(takenAt);
                              const isFuture = dayIso > todayIso;
                              const time = takenAt
                                ? formatMasaDiambil(takenAt.diambilPada, lang)
                                : null;
                              return (
                                <button
                                  type="button"
                                  aria-pressed={isTaken}
                                  tabIndex={medIndex === 0 ? undefined : -1}
                                  disabled={
                                    isFuture || toggling !== null || !weekLoaded
                                  }
                                  onClick={() => toggle(slot.slot, dayIso)}
                                  aria-label={`${t.slots[slot.slot.toLowerCase()] ?? slot.slot} ${t.daysLong[d.getDay()]} ${d.getDate()}${time ? `, ${t.ditandaPada} ${time}` : ""}`}
                                  className="flex min-h-[44px] w-full items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-teal-900 disabled:opacity-40 print:min-h-0 print:p-1 print:opacity-100"
                                >
                                  <span
                                    aria-hidden
                                    className={`flex h-5 w-5 items-center justify-center rounded-sm border-2 print:border-black print:bg-transparent ${
                                      isTaken
                                        ? "border-teal-900 bg-teal-800"
                                        : "border-teal-900 bg-white"
                                    }`}
                                  >
                                    {isTaken && (
                                      <Check
                                        className="h-4 w-4 text-white print:text-black"
                                        strokeWidth={3}
                                      />
                                    )}
                                  </span>
                                </button>
                              );
                            })()}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
        )}

        <div className="mt-4 text-base leading-relaxed text-teal-900 print:mt-2 print:text-black">
          <p>{t.semakNote}</p>
          <p className="mt-1 text-sm text-gray-600 print:text-base print:text-black">
            {t.semakDisclaimer}
          </p>
        </div>
      </main>

      <ConfirmDialog
        open={confirmUntick !== null}
        title={t.buangTanda}
        body={
          confirmUntick
            ? `${slotLabel(confirmUntick.slot)} · ${formatTarikh(confirmUntick.dayIso)}${
                untickTaken
                  ? ` · ${t.ditandaPada} ${formatMasaDiambil(untickTaken.diambilPada, lang)}`
                  : ""
              }. ${t.buangTandaBody}`
            : t.buangTandaBody
        }
        confirmLabel={t.yaBuang}
        cancelLabel={t.kekal}
        onConfirm={() => {
          const pending = confirmUntick;
          setConfirmUntick(null);
          if (pending) void applyToggle(pending.slot, pending.dayIso, false);
        }}
        onCancel={() => setConfirmUntick(null)}
      />

      <LatestCheckinDialog
        open={latestSlot !== null}
        id={id}
        patientName={rekod.nama}
        slot={latestSlot ?? ""}
        slotLabel={latestSlot ? slotLabel(latestSlot) : ""}
        onClose={() => setLatestSlot(null)}
      />
    </div>
  );
}

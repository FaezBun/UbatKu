"use client";

// UbatKu — daily schedule view + exports (.ics, WhatsApp, print) + record delete.
// FE-04: slots sorted Pagi → Malam, plain-language action line first in each
// slot, dose prominent beside the name, fungsi/tips/amaran rendered only when
// present (never fabricated), ≥18px floors on schedule content, and the
// "Paparan Mak Ayah" large-text toggle — a WCAG G178 in-page control that
// sets html.paparan-mak-ayah (globals.css scales the root font to 125%, so
// every rem-based Tailwind size grows together). Failed deletes now surface
// an error instead of failing silently.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  CircleCheck,
  Download,
  Glasses,
  Info,
  MessageCircle,
  Pill,
  Pencil,
  Printer,
  Send,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { OneStepSchedule } from "@/components/one-step-schedule";
import { RoutineCueField } from "@/components/routine-cue-field";
import { ScheduleViewMenu } from "@/components/schedule-view-menu";
import { TemujanjiForm } from "@/components/temujanji-form";
import { WhatsAppPreview } from "@/components/whatsapp-preview";
import { formatTarikh, formatMasaDiambil, localDateIso } from "@/lib/format";
import { setCalendarContext } from "@/lib/calendar-nav";
import { cardCls } from "@/lib/ui";
import {
  SLOT_ORDER,
  buildProgressText,
  buildTtsText,
  buildWhatsAppText,
} from "@/lib/whatsapp";
import type {
  Pengambilan,
  PengambilanListResponse,
  Rekod,
} from "@/shared/types";

const BIG_VIEW_KEY = "ubatku:paparan-mak-ayah";

type CheckInLoadState = "loading" | "ready" | "error";
type CheckInErrorKind = "expired" | "failed";
type CheckInNotice =
  | { kind: "taken"; slot: string; at: string }
  | { kind: "removed"; slot: string };
type CheckInFetchResult =
  | {
      ok: true;
      taken: Record<string, Pengambilan>;
      streak: number;
      day: string;
    }
  | { ok: false; kind: CheckInErrorKind };

function slotRank(slot: string): number {
  const i = SLOT_ORDER.indexOf(slot);
  return i === -1 ? 99 : i;
}

export function JadualClient({
  id,
  userName,
}: {
  id: string;
  userName: string | null;
}) {
  const router = useRouter();
  const { lang, t } = useLang();
  const [rekod, setRekod] = useState<Rekod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadErrorKind, setLoadErrorKind] = useState<
    "expired" | "notfound" | "failed" | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showTemujanji, setShowTemujanji] = useState(false);
  const [temuStatus, setTemuStatus] = useState<string | null>(null);
  const [waOpen, setWaOpen] = useState(false);
  const [big, setBig] = useState(false);
  const [oneStepFor, setOneStepFor] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteRef = useRef(false);
  const deleteErrorRef = useRef<HTMLParagraphElement>(null);

  // "Sudah Makan ✓" — check-offs for today + current streak. The load state
  // is explicit: an unknown/failed GET must never render an enabled
  // "not taken" button, because the POST endpoint is a blind toggle and would
  // delete an existing row.
  const [takenToday, setTakenToday] = useState<Record<string, Pengambilan>>({});
  const [confirmUntick, setConfirmUntick] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [checkInState, setCheckInState] = useState<CheckInLoadState>("loading");
  const [checkInErrorKind, setCheckInErrorKind] =
    useState<CheckInErrorKind | null>(null);
  const [checkInRecordId, setCheckInRecordId] = useState(id);
  const [checkInBusy, setCheckInBusy] = useState(false);
  const [checkInNotice, setCheckInNotice] = useState<CheckInNotice | null>(
    null,
  );
  const [today, setToday] = useState(() => localDateIso());
  const [checkInDay, setCheckInDay] = useState<string | null>(null);
  const checkInTokenRef = useRef(0);
  const checkInBusyRef = useRef(false);
  const idRef = useRef(id);
  const todayRef = useRef(today);
  const checkInStateRef = useRef(checkInState);
  const [ttsBusy, setTtsBusy] = useState(false);
  const [icsBusy, setIcsBusy] = useState(false);
  // Per-medicine "Maklumat ubat" disclosure (fungsi/tips/amaran). Collapsed by
  // default to keep long schedules short; content stays in the DOM and is
  // force-shown for print via `print:block`.
  const [openInfo, setOpenInfo] = useState<Record<string, boolean>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    idRef.current = id;
  }, [id]);

  useEffect(() => {
    todayRef.current = today;
  }, [today]);

  useEffect(() => {
    checkInStateRef.current = checkInState;
  }, [checkInState]);

  // A record switch or local-midnight rollover must not leave the guided view
  // pointing at a previous patient/day.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOneStepFor(null);
  }, [id, today]);

  // Check-in confirmations are transient; clear them after a few seconds so
  // they do not remain above the schedule or inside the guided view.
  useEffect(() => {
    if (!checkInNotice) return;
    const timer = window.setTimeout(() => setCheckInNotice(null), 1200);
    return () => window.clearTimeout(timer);
  }, [checkInNotice]);

  const fetchCheckIns = useCallback(async (): Promise<CheckInFetchResult> => {
    try {
      const r = await fetch(`/api/rekod/${id}/pengambilan`);
      if (r.status === 401) return { ok: false, kind: "expired" };
      if (!r.ok) return { ok: false, kind: "failed" };
      const data = (await r.json()) as PengambilanListResponse;
      const day = today;
      const map: Record<string, Pengambilan> = {};
      for (const p of data.pengambilan) {
        if (p.tarikh === day) map[p.slot] = p;
      }
      return { ok: true, taken: map, streak: data.streak, day };
    } catch {
      return { ok: false, kind: "failed" };
    }
  }, [id, today]);

  const loadPengambilan = useCallback(
    async (opts?: { silent?: boolean }): Promise<CheckInFetchResult | null> => {
      const token = ++checkInTokenRef.current;
      if (!opts?.silent) {
        setCheckInState("loading");
        setCheckInErrorKind(null);
        setCheckInNotice(null);
      }
      const result = await fetchCheckIns();
      if (
        token !== checkInTokenRef.current ||
        id !== idRef.current ||
        today !== todayRef.current
      ) {
        return null;
      }
      setCheckInRecordId(id);
      setCheckInDay(today);
      if (result.ok) {
        setTakenToday(result.taken);
        setStreak(result.streak);
        setCheckInState("ready");
        setCheckInErrorKind(null);
      } else {
        setCheckInState("error");
        setCheckInErrorKind(result.kind);
      }
      return result;
    },
    [fetchCheckIns, id, today],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadPengambilan();
  }, [loadPengambilan]);

  // Next Activity can keep this page mounted. Refresh when the tab becomes
  // visible, when the window regains focus, and at local midnight so a stale
  // yesterday map is never presented as today's check-in.
  useEffect(() => {
    const update = () => {
      const next = localDateIso();
      setToday((prev) => (prev === next ? prev : next));
      if (next === todayRef.current && checkInStateRef.current === "ready") {
        void loadPengambilan({ silent: true });
      }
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
  }, [loadPengambilan]);

  const applyToggle = async (slotName: string, desiredTaken: boolean) => {
    const currentDay = localDateIso();
    if (
      checkInBusyRef.current ||
      checkInState !== "ready" ||
      checkInRecordId !== id ||
      checkInDay !== today ||
      checkInDay !== currentDay ||
      !checkInDay
    ) {
      return;
    }
    const day = checkInDay;
    checkInBusyRef.current = true;
    setCheckInBusy(true);
    setActionError(null);
    setCheckInNotice(null);
    try {
      const r = await fetch(`/api/rekod/${id}/pengambilan`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slot: slotName, tarikh: day }),
      });
      if (r.status === 401) {
        setCheckInState("error");
        setCheckInErrorKind("expired");
        return;
      }
      if (!r.ok) throw new Error("toggle-failed");
      const data = (await r.json()) as {
        taken: boolean;
        pengambilan?: Pengambilan;
      };
      if (id !== idRef.current || day !== todayRef.current) return;
      setTakenToday((prev) => {
        const next = { ...prev };
        if (data.taken && data.pengambilan) next[slotName] = data.pengambilan;
        else delete next[slotName];
        return next;
      });
      // Use the authoritative GET for the list + streak. If it fails, the
      // summary switches to its retry state rather than showing a stale 0/N.
      const refreshed = await loadPengambilan({ silent: true });
      if (!refreshed) return;
      if (!refreshed.ok) return;
      const actual = refreshed.taken[slotName];
      const actualTaken = Boolean(actual);
      if (actualTaken === desiredTaken) {
        setCheckInNotice(
          actual
            ? { kind: "taken", slot: slotName, at: actual.diambilPada }
            : { kind: "removed", slot: slotName },
        );
      } else {
        setActionError(t.failed);
      }
    } catch {
      // Do not blind-retry the blind toggle. Re-fetch and reconcile with the
      // server's authoritative state; only report an error on a real mismatch.
      const refreshed = await loadPengambilan({ silent: true });
      if (!refreshed) return;
      if (!refreshed.ok) return;
      const actual = refreshed.taken[slotName];
      const actualTaken = Boolean(actual);
      if (actualTaken === desiredTaken) {
        setCheckInNotice(
          actual
            ? { kind: "taken", slot: slotName, at: actual.diambilPada }
            : { kind: "removed", slot: slotName },
        );
      } else {
        setActionError(t.failed);
      }
    } finally {
      checkInBusyRef.current = false;
      setCheckInBusy(false);
    }
  };

  const toggleSudahMakan = (slotName: string) => {
    const currentDay = localDateIso();
    if (
      checkInBusyRef.current ||
      checkInState !== "ready" ||
      checkInRecordId !== id ||
      checkInDay !== today ||
      checkInDay !== currentDay
    ) {
      return;
    }
    if (takenToday[slotName]) {
      setConfirmUntick(slotName);
      return;
    }
    void applyToggle(slotName, true);
  };

  // "Baca Untuk Saya" — schedule read aloud via ILMU TTS.
  const readAloud = async () => {
    if (!rekod || ttsBusy) return;
    setTtsBusy(true);
    setActionError(null);
    try {
      const r = await fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ teks: buildTtsText(rekod, lang), lang }),
      });
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      if (audioRef.current) audioRef.current.pause();
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch {
      setActionError(t.failed);
    } finally {
      setTtsBusy(false);
    }
  };

  // FR-08: schedule + appointment → downloadable .ics calendar file. The
  // in-app calendar is a viewing aid; this is the portable export.
  const exportIcs = async () => {
    if (!rekod || icsBusy) return;
    setIcsBusy(true);
    setActionError(null);
    try {
      const r = await fetch("/api/export/ics", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jadual: rekod.jadual,
          temujanji: rekod.extraction.temujanji,
          tarikhMula: localDateIso(),
          lang: rekod.lang,
        }),
      });
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "ubatku-jadual.ics";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setActionError(t.eksportIcsGagal);
    } finally {
      setIcsBusy(false);
    }
  };

  // Page-scoped large-text view: restore the persisted preference after
  // mount (avoids hydration mismatch) and REMOVE the class on unmount so
  // SPA navigation to other pages never leaks the 125% root size there.
  // The preference itself persists in localStorage and is re-applied when
  // the user returns to a schedule page.
  useEffect(() => {
    try {
      if (window.localStorage.getItem(BIG_VIEW_KEY) === "1") setBig(true);
    } catch {
      // storage unavailable — preference simply not restored
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("paparan-mak-ayah", big);
    return () => {
      document.documentElement.classList.remove("paparan-mak-ayah");
    };
  }, [big]);

  const toggleBig = () => {
    const next = !big;
    setBig(next);
    try {
      window.localStorage.setItem(BIG_VIEW_KEY, next ? "1" : "0");
    } catch {
      // best-effort preference
    }
  };

  const load = useCallback(async () => {
    setError(null);
    setLoadErrorKind(null);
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
      const data = await r.json();
      setRekod(data as Rekod);
    } catch {
      setError(t.muatGagal);
      setLoadErrorKind("failed");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const deleteRekod = async () => {
    if (!rekod || deleteRef.current) return;
    deleteRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/rekod/${id}`, { method: "DELETE" });
      if (res.ok || res.status === 404) {
        // 404 after a retry means the record was already deleted — the
        // desired end state was reached; do not report a failure (DELETE
        // is idempotent).
        router.push("/");
        // If navigation is slow, do not leave the button stuck at "Memadam…".
        setDeleting(false);
        return;
      }
      setDeleteError(t.padamGagal);
      setDeleting(false);
      requestAnimationFrame(() => deleteErrorRef.current?.focus());
    } catch {
      setDeleteError(t.masalahRangkaian);
      setDeleting(false);
      requestAnimationFrame(() => deleteErrorRef.current?.focus());
    } finally {
      deleteRef.current = false;
    }
  };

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
                onClick={load}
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

  // FE-05: one source of truth for the WhatsApp message — the preview
  // dialog shows this exact string and the link encodes this exact string.
  // FE-07: the message is built in the RECORD's content language, not the
  // UI language, so an EN interface never rewrites BM clinical content.
  const waMessage = buildWhatsAppText(rekod, rekod.lang);
  const waHref = `https://wa.me/?text=${encodeURIComponent(waMessage)}`;
  const slots = [...rekod.jadual.jadualHarian].sort(
    (a, b) => slotRank(a.slot) - slotRank(b.slot),
  );
  const contentLangName = rekod.lang === "en" ? t.bahasaEn : t.bahasaMs;
  const temujanji = rekod.extraction.temujanji;
  const deleteDate = formatTarikh(
    temujanji?.tarikh ?? rekod.updatedAt.slice(0, 10),
  );
  const appointmentPast = Boolean(
    temujanji?.tarikh && temujanji.tarikh < localDateIso(),
  );
  const appointmentOnly = slots.length === 0 && Boolean(temujanji?.tarikh);
  const slotLabel = (slot: string) => t.slots[slot.toLowerCase()] ?? slot;
  const checkInReady =
    checkInRecordId === id && checkInState === "ready" && checkInDay === today;
  const checkInFailed =
    checkInRecordId === id && checkInState === "error" && checkInDay === today;
  const checkInLoading = !checkInReady && !checkInFailed;
  const takenCount = checkInReady
    ? slots.filter((slot) => takenToday[slot.slot]).length
    : 0;
  const allSlotsTaken =
    checkInReady && slots.length > 0 && takenCount === slots.length;
  const oneStepSlots = slots.filter((slot) => slot.ubat.length > 0);
  const oneStep = oneStepFor === id && oneStepSlots.length > 0;
  const oneStepCheckInPhase = checkInReady
    ? "ready"
    : checkInFailed
      ? "error"
      : "loading";
  const oneStepCheckInErrorKind = checkInFailed ? checkInErrorKind : null;
  const activeCheckInNotice =
    checkInRecordId === id && checkInDay === today ? checkInNotice : null;
  const closeOneStep = () => {
    setOneStepFor(null);
    requestAnimationFrame(() =>
      document.getElementById("schedule-view-toggle")?.focus(),
    );
  };
  const toggleOneStep = () => {
    if (oneStep) closeOneStep();
    else setOneStepFor(id);
  };
  // Join slot medicines back to the confirmed extraction by stable ID. This
  // is the only source for the recorded label instruction — never a name
  // guess and never text borrowed from another medicine.
  const itemById = new Map(rekod.extraction.items.map((u) => [u.id, u]));

  const appointmentSection = temujanji?.tarikh ? (
    <section className={`${cardCls} mt-6 print:break-inside-avoid`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display flex min-w-0 items-center gap-2 text-lg font-bold text-teal-900">
          <Calendar
            className="h-6 w-6 text-teal-700"
            strokeWidth={2.5}
            aria-hidden
          />{" "}
          {t.appointment}
        </h2>
        <span className="rounded-full border-2 border-amber-600 bg-amber-100 px-3 py-0.5 text-sm font-bold text-amber-900">
          {appointmentPast ? t.temuSudahLepas : t.temuAkanDatang}
        </span>
      </div>
      <p className="tabular-nums mt-2 text-lg text-gray-800">
        {formatTarikh(temujanji.tarikh)}
        {temujanji.masa ? ` · ${temujanji.masa}` : ""}
      </p>
      {temujanji.klinik && (
        <p className="text-base text-gray-600">{temujanji.klinik}</p>
      )}
      {temujanji.doktor && (
        <p className="text-base text-gray-600">{temujanji.doktor}</p>
      )}
      {temujanji.nota && (
        <p className="text-base text-gray-500">{temujanji.nota}</p>
      )}
      {appointmentOnly && (
        <>
          <p className="mt-2 text-base font-medium text-teal-900">
            {t.appointmentOnlyNote}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3 print:hidden">
            <button
              type="button"
              onClick={() => {
                setTemuStatus(null);
                setShowTemujanji(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border-2 border-amber-700 bg-amber-100 px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
            >
              <Pencil className="h-5 w-5" strokeWidth={2.5} aria-hidden />{" "}
              {t.suntingTemujanji}
            </button>
            <Link
              href={`/kalendar?rekod=${encodeURIComponent(id)}&tarikh=${encodeURIComponent(temujanji.tarikh)}`}
              onClick={() =>
                setCalendarContext({
                  rekodId: id,
                  tarikh: temujanji.tarikh,
                })
              }
              className="inline-flex min-h-[44px] items-center rounded-lg border-2 border-teal-800 bg-white px-4 py-2 text-base font-semibold text-teal-900 hover:bg-teal-50 print:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              {t.viewInCalendar}
            </Link>
          </div>
        </>
      )}
    </section>
  ) : null;

  return (
    <div className="flex min-h-screen flex-col pb-28 print:min-h-0 print:pb-0">
      <header className="flex flex-wrap items-center justify-between gap-y-2 border-b-2 border-teal-900/15 bg-white/80 backdrop-blur px-5 py-3 print:hidden">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-base font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          <ArrowLeft
            className="h-8 w-8 shrink-0"
            strokeWidth={2.5}
            aria-hidden
          />{" "}
          {t.back}
        </button>
        <div className="flex items-center gap-3">
          {userName && (
            <span className="hidden text-sm text-gray-600 sm:inline">
              {userName}
            </span>
          )}
          <button
            type="button"
            onClick={() => signOut({ redirectTo: "/" })}
            className="min-h-[44px] px-2 text-sm font-medium text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            {t.logout}
          </button>
          <LangToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-6">
        <h1 className="font-display flex items-center gap-3 text-2xl font-bold text-teal-900 sm:text-3xl">
          <Pill
            className="h-8 w-8 text-teal-700"
            strokeWidth={2.5}
            aria-hidden
          />{" "}
          {rekod.nama}
        </h1>
        <p className="mt-1 text-base text-gray-600">{t.jadualTitle}</p>
        {/* FE-07: the content language is a property of the record —
            changing the UI language does not translate it. */}
        <p className="mt-1 text-sm text-gray-600">
          <span
            role="img"
            aria-label={contentLangName}
            className="rounded-full border-2 border-teal-700 px-2 py-0.5 text-xs font-bold text-teal-800"
          >
            {rekod.lang.toUpperCase()}
          </span>
          {lang !== rekod.lang &&
            ` ${t.kandunganNota.replace("{lang}", contentLangName)}`}
        </p>

        {!appointmentOnly && temujanji?.tarikh && (
          <div className="mt-2 flex flex-wrap items-center justify-end gap-x-3 gap-y-2 text-base text-gray-700 print:hidden">
            <span className="tabular-nums inline-flex items-center gap-1">
              <Calendar
                className="h-5 w-5 text-teal-700"
                strokeWidth={2.5}
                aria-hidden
              />
              {formatTarikh(temujanji.tarikh)}
              {temujanji.masa ? ` · ${temujanji.masa}` : ""}
            </span>
            <span className="rounded-full border-2 border-amber-600 bg-amber-100 px-2 py-0.5 text-sm font-bold text-amber-900">
              {appointmentPast ? t.temuSudahLepas : t.temuAkanDatang}
            </span>
            <button
              type="button"
              onClick={() => {
                setTemuStatus(null);
                setShowTemujanji(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border-2 border-amber-700 bg-amber-100 px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
            >
              <Pencil className="h-5 w-5" strokeWidth={2.5} aria-hidden />{" "}
              {t.suntingTemujanji}
            </button>
            <Link
              href={`/kalendar?rekod=${encodeURIComponent(id)}&tarikh=${encodeURIComponent(temujanji.tarikh)}`}
              onClick={() =>
                setCalendarContext({
                  rekodId: id,
                  tarikh: temujanji.tarikh,
                })
              }
              className="inline-flex min-h-[44px] items-center font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              {t.viewInCalendar}
            </Link>
          </div>
        )}

        {/* WCAG G178 in-page text control: prominent, labelled, ≥44px,
            state exposed via aria-pressed (never colour alone). */}
        <div className="mt-4 flex flex-wrap items-center gap-3 print:hidden">
          <button
            type="button"
            onClick={toggleBig}
            aria-pressed={big}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 px-5 py-3 text-lg font-semibold shadow-[3px_3px_0_0_rgba(19,78,74,0.3)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 ${
              big
                ? "border-teal-800 bg-teal-700 text-white"
                : "border-teal-800 bg-white text-teal-900 hover:bg-teal-50"
            }`}
          >
            <Glasses className="h-6 w-6" strokeWidth={2.5} aria-hidden />{" "}
            {t.paparanBesar}
          </button>
          <ScheduleViewMenu
            id={id}
            oneStep={oneStep}
            oneStepAvailable={oneStepSlots.length > 0}
            onToggleOneStep={toggleOneStep}
          />
        </div>

        {!oneStep && !appointmentOnly && slots.length > 0 && (
          <section
            aria-labelledby="semakan-hari-ini"
            className={`${cardCls} mt-4 print:hidden`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="semakan-hari-ini"
                className="font-display text-lg font-bold text-teal-900"
              >
                {t.semakanHariIni}
              </h2>
              {checkInReady && (
                <p className="text-base font-semibold text-teal-900">
                  {t.semakanProgress
                    .replace("{done}", String(takenCount))
                    .replace("{total}", String(slots.length))}
                </p>
              )}
            </div>

            {checkInLoading && (
              <p
                role="status"
                aria-live="polite"
                className="mt-2 text-base text-teal-800"
              >
                {t.semakanLoading}
              </p>
            )}

            {checkInFailed && (
              <div
                role="alert"
                className="mt-2 flex flex-wrap items-center gap-2 text-base font-semibold text-red-800"
              >
                <span>
                  {checkInErrorKind === "expired"
                    ? t.sessionTamat
                    : t.semakanLoadGagal}
                </span>
                {checkInErrorKind === "expired" ? (
                  <button
                    type="button"
                    onClick={() => signOut({ redirectTo: "/?mode=login" })}
                    className="min-h-[44px] px-2 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                  >
                    {t.logMasukSemula}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void loadPengambilan()}
                    className="min-h-[44px] px-2 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                  >
                    {t.semakanRetry}
                  </button>
                )}
              </div>
            )}

            {checkInReady && (
              <>
                <p
                  className={`mt-2 text-lg font-semibold ${
                    allSlotsTaken ? "text-green-800" : "text-teal-900"
                  }`}
                >
                  {allSlotsTaken ? t.hariLengkap : t.masihBelum}
                </p>
                <ul className="mt-2 space-y-1 text-base text-teal-900">
                  {slots.map((slot) => {
                    const taken = takenToday[slot.slot];
                    return (
                      <li
                        key={slot.slot}
                        className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
                      >
                        <span className="font-semibold">
                          {slotLabel(slot.slot)}
                        </span>
                        <span
                          className={taken ? "text-green-800" : "text-gray-700"}
                        >
                          {taken
                            ? `${t.ditandaPada} ${formatMasaDiambil(taken.diambilPada, lang)}`
                            : t.belumDitanda}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">
                  {t.semakanHint}
                </p>
              </>
            )}
          </section>
        )}

        {!oneStep && activeCheckInNotice && (
          <p
            role="status"
            aria-live="polite"
            className="mt-3 rounded-lg border-2 border-green-700 bg-green-50 p-3 text-base font-semibold text-green-900 print:hidden"
          >
            {activeCheckInNotice.kind === "taken"
              ? t.semakanTakenNotice
                  .replace("{slot}", slotLabel(activeCheckInNotice.slot))
                  .replace(
                    "{time}",
                    formatMasaDiambil(activeCheckInNotice.at, lang),
                  )
              : t.semakanRemovedNotice.replace(
                  "{slot}",
                  slotLabel(activeCheckInNotice.slot),
                )}
          </p>
        )}

        {actionError && (
          <p
            role="alert"
            className="mt-4 rounded-lg border-2 border-red-400 bg-red-50 p-3 text-base text-red-800"
          >
            {actionError}
          </p>
        )}

        {temuStatus && (
          <p
            role="status"
            className="mt-4 rounded-lg border-2 border-teal-700 bg-teal-50 p-3 text-base font-semibold text-teal-900"
          >
            {temuStatus}
          </p>
        )}

        {/* An appointment-only record is valid: lead with its details and
            never imply that saving the appointment failed. */}
        {appointmentOnly && appointmentSection}

        {slots.length === 0 ? (
          appointmentOnly ? (
            <p className={`${cardCls} mt-6 text-lg text-teal-900`}>
              {t.tiadaUbat}
            </p>
          ) : (
            <p className={`${cardCls} mt-6 text-lg text-teal-900`}>
              {t.jadualBelumDijana}
            </p>
          )
        ) : (
          <>
            {oneStep && (
              <OneStepSchedule
                rekod={rekod}
                slots={oneStepSlots}
                takenToday={takenToday}
                checkInPhase={oneStepCheckInPhase}
                checkInErrorKind={oneStepCheckInErrorKind}
                checkInBusy={checkInBusy}
                notice={activeCheckInNotice}
                onToggleSlot={toggleSudahMakan}
                onRetry={() => void loadPengambilan()}
                onExpired={() => signOut({ redirectTo: "/?mode=login" })}
                onExit={closeOneStep}
              />
            )}
            <ol
              className={`mt-6 space-y-4${oneStep ? " hidden print:block" : ""}`}
            >
              {slots.map((slot, i) => (
                <li key={i} className={cardCls}>
                  <div className="flex items-baseline justify-between gap-3 print:break-after-avoid">
                    <h2 className="font-display text-xl font-bold text-teal-900">
                      {t.slots[slot.slot.toLowerCase()] ?? slot.slot}
                    </h2>
                    <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                      {slot.waktuCadangan && (
                        <span className="tabular-nums text-lg text-gray-600">
                          {slot.waktuCadangan}
                        </span>
                      )}
                      <span className="rounded-full border-2 border-teal-700 bg-teal-50 px-2 py-0.5 text-sm font-bold text-teal-900">
                        {slot.ubat.length}{" "}
                        {slot.ubat.length === 1 ? t.ubatJenisSatu : t.ubatJenis}
                      </span>
                    </div>
                  </div>
                  <RoutineCueField
                    rekodId={id}
                    slot={slot.slot}
                    cue={rekod.rutin?.[slot.slot] ?? null}
                    onSaved={(slotName, cue) => {
                      setRekod((prev) => {
                        if (!prev) return prev;
                        const rutin = { ...(prev.rutin ?? {}) };
                        if (cue) rutin[slotName] = cue;
                        else delete rutin[slotName];
                        return { ...prev, rutin };
                      });
                    }}
                  />
                  {/* Plain-language action line first (COGA: the important
                    information at the beginning of the chunk). */}
                  {slot.peringatan && (
                    <p className="mt-2 flex items-start gap-2 text-lg leading-relaxed text-teal-900">
                      <CircleCheck
                        className="mt-1 h-6 w-6 shrink-0 text-teal-700"
                        strokeWidth={2.5}
                        aria-hidden
                      />
                      <span>{slot.peringatan}</span>
                    </p>
                  )}
                  <ul className="mt-2 space-y-2">
                    {slot.ubat.map((u) => {
                      const terangan = rekod.jadual.teranganUbat[u.id];
                      const recordedInstruction =
                        itemById.get(u.id)?.arahan?.trim() || null;
                      return (
                        <li
                          key={u.id}
                          className="rounded-lg border-2 border-teal-800/20 bg-teal-50 px-4 py-3 print:break-inside-avoid"
                        >
                          {/* UMS: dose clearly separated from timing, adjacent
                            to the name, numerals, prominent. */}
                          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-lg font-semibold text-teal-900">
                            <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                              {u.namaLabel}
                            </span>
                            <span className="font-bold tabular-nums text-teal-900">
                              {u.dos}
                            </span>
                          </p>
                          {u.warnaBentuk && (
                            <p className="text-base text-gray-600">
                              {u.warnaBentuk}
                            </p>
                          )}
                          {recordedInstruction && (
                            <p className="mt-1 text-base leading-relaxed text-teal-900">
                              <span className="font-semibold">
                                {t.recordedInstruction}:
                              </span>{" "}
                              {recordedInstruction}
                            </p>
                          )}
                          {(terangan?.fungsiMudah ||
                            terangan?.tips ||
                            terangan?.amaran) && (
                            <div className="mt-1">
                              <button
                                type="button"
                                aria-expanded={openInfo[u.id] ?? false}
                                onClick={() =>
                                  setOpenInfo((prev) => ({
                                    ...prev,
                                    [u.id]: !prev[u.id],
                                  }))
                                }
                                className="ubat-info-toggle inline-flex min-h-[44px] items-center gap-1 rounded-lg border-2 border-teal-800/40 bg-white px-3 py-1 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 print:hidden"
                              >
                                <Info
                                  className="h-4 w-4"
                                  strokeWidth={2.5}
                                  aria-hidden
                                />{" "}
                                {openInfo[u.id] ? t.tutup : t.ubatInfo}
                              </button>
                              <div
                                className={
                                  openInfo[u.id]
                                    ? "ubat-info-panel mt-1"
                                    : "ubat-info-panel mt-1 hidden"
                                }
                              >
                                {terangan?.fungsiMudah && (
                                  <div className="mt-1">
                                    <p className="text-sm font-semibold text-teal-800">
                                      {t.fungsi}
                                    </p>
                                    <p className="text-base leading-relaxed text-gray-700">
                                      {terangan.fungsiMudah}
                                    </p>
                                  </div>
                                )}
                                {terangan?.tips && (
                                  <div className="mt-1">
                                    <p className="text-sm font-semibold text-teal-800">
                                      {t.tips}
                                    </p>
                                    <p className="text-base leading-relaxed text-gray-700">
                                      {terangan.tips}
                                    </p>
                                  </div>
                                )}
                                {terangan?.amaran && (
                                  <div className="mt-1 flex items-center justify-between gap-3 rounded-lg border-2 border-amber-500 bg-amber-50 p-2">
                                    <div className="min-w-0 flex-1 text-left">
                                      <p className="text-sm font-semibold text-amber-800">
                                        {t.amaran}
                                      </p>
                                      <p className="text-base leading-relaxed text-amber-900">
                                        {terangan.amaran}
                                      </p>
                                    </div>
                                    <TriangleAlert
                                      className="h-7 w-7 shrink-0 text-amber-600"
                                      strokeWidth={2.5}
                                      aria-hidden
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {/* "Sudah Makan ✓" — one tap per slot per day (adherence
                    check-off + Real User usage evidence). The control only
                    exists after the authoritative GET succeeds; an unknown
                    state must not look like an untaken slot. */}
                  {checkInReady && (
                    <div className="mt-4 print:hidden">
                      <button
                        type="button"
                        onClick={() => toggleSudahMakan(slot.slot)}
                        aria-pressed={Boolean(takenToday[slot.slot])}
                        disabled={checkInBusy}
                        className={`flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl border-2 px-6 py-3 text-lg font-bold shadow-[3px_3px_0_0_rgba(21,128,61,0.35)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-900 ${
                          takenToday[slot.slot]
                            ? "border-green-900 bg-green-700 text-white"
                            : "border-green-800 bg-white text-green-900 hover:bg-green-50"
                        }`}
                      >
                        <Check
                          className="h-7 w-7"
                          strokeWidth={3}
                          aria-hidden
                        />
                        {takenToday[slot.slot]
                          ? `${t.sudahMakan} · ${t.ditandaPada} ${formatMasaDiambil(takenToday[slot.slot].diambilPada, lang)}`
                          : t.sudahMakan}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </>
        )}

        {!appointmentOnly && appointmentSection}

        <div
          className={`mt-6 flex flex-wrap gap-3 print:hidden${oneStep ? " hidden" : ""}`}
        >
          <Link
            href={`/jadual/${id}/sunting`}
            className="rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.2)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <Pencil
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.suntingBtn}
          </Link>
          <button
            type="button"
            onClick={() => void exportIcs()}
            disabled={icsBusy || !rekod}
            className="rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.2)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <Download
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {icsBusy ? t.eksportIcsSedia : t.exportIcs}
          </button>
          {!temujanji?.tarikh && (
            <button
              type="button"
              onClick={() => {
                setTemuStatus(null);
                setShowTemujanji(true);
              }}
              className="rounded-xl border-2 border-amber-700 bg-amber-400 px-5 py-3 text-base font-semibold text-amber-950 shadow-[3px_3px_0_0_rgba(120,53,15,0.35)] transition-transform hover:bg-amber-300 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
            >
              <Calendar
                className="mr-1 inline h-5 w-5"
                strokeWidth={2.5}
                aria-hidden
              />{" "}
              {t.tambahTemujanji}
            </button>
          )}
          <button
            type="button"
            onClick={() => setWaOpen(true)}
            className="rounded-xl border-2 border-green-800 bg-green-700 px-5 py-3 text-base font-semibold text-white shadow-[3px_3px_0_0_rgba(22,101,52,0.4)] transition-transform hover:bg-green-700 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-900"
          >
            <MessageCircle
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.exportWa}
          </button>
          <button
            type="button"
            onClick={readAloud}
            disabled={ttsBusy || !rekod}
            className="rounded-xl border-2 border-amber-700 bg-amber-400 px-5 py-3 text-base font-semibold text-amber-950 shadow-[3px_3px_0_0_rgba(120,53,15,0.35)] transition-transform hover:bg-amber-300 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
          >
            <BookOpen
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {ttsBusy ? t.sediakanSuara : t.bacaUntukSaya}
          </button>
          {rekod && checkInReady && (
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                buildProgressText(rekod, takenToday, streak, lang),
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.2)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              <Send
                className="mr-1 inline h-5 w-5"
                strokeWidth={2.5}
                aria-hidden
              />{" "}
              {t.hantarProgress}
            </a>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.2)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <Printer
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.print}
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => setConfirmDelete(true)}
            aria-label={deleting ? t.memadam : t.delete}
            title={deleting ? t.memadam : t.delete}
            className="inline-flex h-11 w-11 items-center justify-center rounded-none border-2 border-red-800/80 bg-white text-red-700 shadow-[3px_3px_0_0_rgba(153,27,27,0.25)] transition-transform hover:bg-red-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
          >
            <Trash2 className="h-5 w-5" strokeWidth={2.5} aria-hidden />
          </button>
        </div>

        {deleteError && (
          <p
            ref={deleteErrorRef}
            tabIndex={-1}
            role="alert"
            className="mt-3 rounded-lg border-2 border-red-400 bg-red-50 p-3 text-base text-red-800"
          >
            {deleteError}
          </p>
        )}
      </main>

      <footer className="px-5 pb-6">
        {/* FE-07: the footer is app chrome — always the UI language. The
            record's stored disclaimer travels with the WhatsApp message.
            FE-05: the disclaimer prints as safety content. */}
        <p className="mx-auto max-w-2xl text-center text-base leading-relaxed text-gray-700">
          {t.disclaimer}
        </p>
      </footer>

      <WhatsAppPreview
        text={waMessage}
        href={waHref}
        contentLangName={contentLangName}
        open={waOpen}
        onClose={() => setWaOpen(false)}
      />

      {showTemujanji && (
        <TemujanjiForm
          rekod={rekod}
          onClose={() => setShowTemujanji(false)}
          onSaved={(savedTarikh) => {
            setShowTemujanji(false);
            setTemuStatus(savedTarikh ? t.temuDisimpan : t.temuDibuang);
            load();
          }}
        />
      )}

      <ConfirmDialog
        open={confirmUntick !== null}
        title={t.buangTanda}
        body={
          confirmUntick
            ? `${slotLabel(confirmUntick)}${
                takenToday[confirmUntick]
                  ? ` · ${t.ditandaPada} ${formatMasaDiambil(takenToday[confirmUntick].diambilPada, lang)}`
                  : ""
              }. ${t.buangTandaBody}`
            : t.buangTandaBody
        }
        confirmLabel={t.yaBuang}
        cancelLabel={t.kekal}
        onConfirm={() => {
          const slot = confirmUntick;
          setConfirmUntick(null);
          if (slot) void applyToggle(slot, false);
        }}
        onCancel={() => setConfirmUntick(null)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title={
          lang === "bm" ? `Padam rekod ${rekod.nama}?` : `Delete ${rekod.nama}?`
        }
        body={`${deleteDate}. ${t.padamRekodBody}`}
        confirmLabel={t.delete}
        cancelLabel={t.kekal}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteRekod();
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}

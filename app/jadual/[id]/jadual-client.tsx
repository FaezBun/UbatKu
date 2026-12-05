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
  Calendar,
  Check,
  CircleCheck,
  Glasses,
  ListChecks,
  MessageCircle,
  Pill,
  Pencil,
  Printer,
  Send,
  Trash2,
  TriangleAlert,
  Volume2,
} from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { TemujanjiForm } from "@/components/temujanji-form";
import { WhatsAppPreview } from "@/components/whatsapp-preview";
import { formatTarikh } from "@/lib/format";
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
  SlotMasa,
} from "@/shared/types";

const BIG_VIEW_KEY = "ubatku:paparan-mak-ayah";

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
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteRef = useRef(false);

  // "Sudah Makan ✓" — check-offs for today + current streak.
  const [takenToday, setTakenToday] = useState<Record<string, Pengambilan>>({});
  const [confirmUntick, setConfirmUntick] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [ttsBusy, setTtsBusy] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const localDateIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const loadPengambilan = useCallback(async () => {
    try {
      const r = await fetch(`/api/rekod/${id}/pengambilan`);
      if (!r.ok) return;
      const data = (await r.json()) as PengambilanListResponse;
      const today = localDateIso();
      const map: Record<string, Pengambilan> = {};
      for (const p of data.pengambilan) {
        if (p.tarikh === today) map[p.slot] = p;
      }
      setTakenToday(map);
      setStreak(data.streak);
    } catch {
      // check-offs are best-effort on load
    }
  }, [id]);

  useEffect(() => {
    loadPengambilan();
  }, [loadPengambilan]);

  const applyToggle = async (slotName: string) => {
    try {
      const r = await fetch(`/api/rekod/${id}/pengambilan`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slot: slotName, tarikh: localDateIso() }),
      });
      if (!r.ok) throw new Error();
      const data = await r.json();
      setTakenToday((prev) => {
        const next = { ...prev };
        if (data.taken && data.pengambilan) next[slotName] = data.pengambilan;
        else delete next[slotName];
        return next;
      });
      loadPengambilan(); // refresh streak
    } catch {
      setActionError(t.failed);
    }
  };

  const toggleSudahMakan = (slotName: string) => {
    if (takenToday[slotName]) {
      setConfirmUntick(slotName);
      return;
    }
    void applyToggle(slotName);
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
    } catch {
      setDeleteError(t.masalahRangkaian);
      setDeleting(false);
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
          <Link
            href={`/kalendar?rekod=${encodeURIComponent(id)}&tarikh=${encodeURIComponent(temujanji.tarikh)}`}
            onClick={() =>
              setCalendarContext({
                rekodId: id,
                tarikh: temujanji.tarikh,
              })
            }
            className="mt-3 inline-flex min-h-[44px] items-center rounded-lg border-2 border-teal-800 bg-white px-4 py-2 text-base font-semibold text-teal-900 hover:bg-teal-50 print:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            {t.viewInCalendar}
          </Link>
        </>
      )}
    </section>
  ) : null;

  // Remove one time-of-day slot (e.g. doctor stopped the night dose).
  // Identity-based (not display index): the list is sorted for display, so
  // the visible position must never be used to index the original array.
  const deleteSlot = async (slot: SlotMasa) => {
    const slotName = t.slots[slot.slot.toLowerCase()] ?? slot.slot;
    if (!window.confirm(`${t.buangSlot} (${slotName})`)) return;
    const jadualBaru = {
      ...rekod.jadual,
      jadualHarian: rekod.jadual.jadualHarian.filter((s) => s !== slot),
    };
    try {
      const res = await fetch(`/api/rekod/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          extraction: rekod.extraction,
          jadual: jadualBaru,
        }),
      });
      if (res.ok) {
        setActionError(null);
        load();
      } else {
        setActionError(t.padamGagal);
      }
    } catch {
      setActionError(t.masalahRangkaian);
    }
  };

  return (
    <div className="flex min-h-screen flex-col pb-20 print:min-h-0 print:pb-0">
      <header className="flex flex-wrap items-center justify-between gap-y-2 border-b-2 border-teal-900/15 bg-white/80 backdrop-blur px-5 py-3 print:hidden">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="min-h-[44px] px-2 text-sm font-semibold text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          ← {t.back}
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
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-base text-gray-700 print:hidden">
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
          <Link
            href={`/jadual/${id}/semak`}
            className="ml-auto inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.2)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <ListChecks className="h-5 w-5" strokeWidth={2.5} aria-hidden />{" "}
            {t.semakLink}
          </Link>
        </div>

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
          <ol className="mt-6 space-y-4">
            {slots.map((slot, i) => (
              <li key={i} className={cardCls}>
                <div className="flex items-baseline justify-between gap-3 print:break-after-avoid">
                  <h2 className="font-display text-xl font-bold text-teal-900">
                    {t.slots[slot.slot.toLowerCase()] ?? slot.slot}
                  </h2>
                  <div className="flex min-w-0 items-center gap-2">
                    {slot.waktuCadangan && (
                      <span className="tabular-nums text-lg text-gray-600">
                        {slot.waktuCadangan}
                      </span>
                    )}
                  </div>
                </div>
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
                        <p className="text-lg font-semibold text-teal-900">
                          {u.namaLabel}{" "}
                          <span className="ml-1 inline-block max-w-full break-words rounded-md border-2 border-teal-800/70 bg-white px-2 py-0.5 text-lg font-bold tabular-nums text-teal-900">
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
                      </li>
                    );
                  })}
                </ul>

                {/* "Sudah Makan ✓" — one tap per slot per day (adherence
                    check-off + Real User usage evidence). */}
                {(() => {
                  const taken = takenToday[slot.slot];
                  const time = taken
                    ? new Date(taken.diambilPada).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : null;
                  return (
                    <div className="mt-4 print:hidden">
                      <button
                        type="button"
                        onClick={() => toggleSudahMakan(slot.slot)}
                        aria-pressed={Boolean(taken)}
                        className={`flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl border-2 px-6 py-3 text-lg font-bold shadow-[3px_3px_0_0_rgba(21,128,61,0.35)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-900 ${
                          taken
                            ? "border-green-900 bg-green-700 text-white"
                            : "border-green-800 bg-white text-green-900 hover:bg-green-50"
                        }`}
                      >
                        <Check
                          className="h-7 w-7"
                          strokeWidth={3}
                          aria-hidden
                        />
                        {taken
                          ? `${t.sudahMakan} · ${t.diambilPada} ${time}`
                          : t.sudahMakan}
                      </button>
                    </div>
                  );
                })()}

                <details className="mt-3 border-t-2 border-teal-900/10 pt-1 print:hidden">
                  <summary className="flex min-h-[44px] cursor-pointer items-center text-base font-semibold text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900">
                    {t.manageSlot}
                  </summary>
                  <button
                    type="button"
                    onClick={() => deleteSlot(slot)}
                    className="mt-1 min-h-[44px] rounded-lg border-2 border-red-800/80 bg-white px-4 py-2 text-base font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
                  >
                    {t.removeSlotBtn}
                  </button>
                </details>
              </li>
            ))}
          </ol>
        )}

        {!appointmentOnly && appointmentSection}

        <div className="mt-6 flex flex-wrap gap-3 print:hidden">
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
            {temujanji ? t.suntingTemujanji : t.tambahTemujanji}
          </button>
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
            <Volume2
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {ttsBusy ? t.sediakanSuara : t.bacaUntukSaya}
          </button>
          {rekod && (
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
        </div>

        <section className="mt-8 rounded-2xl border-2 border-red-900/30 bg-white p-5 print:hidden">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-lg font-bold text-teal-900">
              {t.manageRecord}
            </h2>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirmDelete(true)}
              className="ml-auto min-h-[44px] rounded-xl border-2 border-red-800/80 bg-white px-5 py-3 text-base font-semibold text-red-700 shadow-[3px_3px_0_0_rgba(153,27,27,0.25)] transition-transform hover:bg-red-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
            >
              <Trash2
                className="mr-1 inline h-5 w-5"
                strokeWidth={2.5}
                aria-hidden
              />{" "}
              {deleting ? t.memadam : t.delete}
            </button>
          </div>
          <p className="mt-1 text-base text-gray-700">{t.manageRecordHint}</p>
          {deleteError && (
            <p
              role="alert"
              className="mt-3 rounded-lg border-2 border-red-400 bg-red-50 p-3 text-base text-red-800"
            >
              {deleteError}
            </p>
          )}
        </section>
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
        body={t.buangTandaBody}
        confirmLabel={t.yaBuang}
        cancelLabel={t.kekal}
        onConfirm={() => {
          const slot = confirmUntick;
          setConfirmUntick(null);
          if (slot) void applyToggle(slot);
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

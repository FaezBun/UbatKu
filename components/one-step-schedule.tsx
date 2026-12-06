"use client";

// UbatKu — optional one-slot-at-a-time guided schedule. Navigation only moves
// between slots; check-in stays a separate, slot-level action so Next/Previous
// can never record a tick. The normal schedule remains mounted for print.
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  List,
  TriangleAlert,
} from "lucide-react";
import { useLang } from "@/components/lang-provider";
import { RoutineCueField } from "@/components/routine-cue-field";
import { formatMasaDiambil } from "@/lib/format";
import { cardCls } from "@/lib/ui";
import type { Pengambilan, Rekod, SlotMasa } from "@/shared/types";

type CheckInPhase = "loading" | "ready" | "error";
type CheckInErrorKind = "expired" | "failed" | null;
type CheckInNotice =
  | { kind: "taken"; slot: string; at: string }
  | { kind: "removed"; slot: string };

export function OneStepSchedule({
  rekod,
  slots,
  takenToday,
  checkInPhase,
  checkInErrorKind,
  checkInBusy,
  notice,
  onToggleSlot,
  onRetry,
  onExpired,
  onExit,
}: {
  rekod: Rekod;
  slots: SlotMasa[];
  takenToday: Record<string, Pengambilan>;
  checkInPhase: CheckInPhase;
  checkInErrorKind: CheckInErrorKind;
  checkInBusy: boolean;
  notice: CheckInNotice | null;
  onToggleSlot: (slot: string) => void;
  onRetry: () => void;
  onExpired: () => void;
  onExit: () => void;
}) {
  const { lang, t } = useLang();
  const [index, setIndex] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const mountedRef = useRef(false);

  const safeIndex = Math.min(index, Math.max(0, slots.length - 1));
  const slot = slots[safeIndex];
  const stepKey = safeIndex;

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    headingRef.current?.focus();
  }, [stepKey]);

  if (!slot) return null;

  const slotLabel = (name: string) => t.slots[name.toLowerCase()] ?? name;
  const taken = takenToday[slot.slot];
  const takenTime = taken ? formatMasaDiambil(taken.diambilPada, lang) : null;
  const visibleNotice = notice && notice.slot === slot.slot ? notice : null;
  const noticeTime =
    visibleNotice?.kind === "taken"
      ? formatMasaDiambil(visibleNotice.at, lang)
      : null;
  const prevSlot = safeIndex > 0 ? slots[safeIndex - 1] : null;
  const nextSlot = safeIndex < slots.length - 1 ? slots[safeIndex + 1] : null;
  const itemById = new Map(rekod.extraction.items.map((u) => [u.id, u]));

  return (
    <section
      aria-labelledby="one-step-heading"
      className={`${cardCls} mt-6 print:hidden`}
    >
      <nav
        aria-label={t.langkahNavLabel}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <button
          type="button"
          disabled={!prevSlot}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          aria-label={`${t.langkahSebelumAria}${
            prevSlot ? `: ${slotLabel(prevSlot.slot)}` : ""
          }`}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-lg font-semibold text-teal-900 hover:bg-teal-50 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          <ChevronLeft className="h-6 w-6" strokeWidth={2.5} aria-hidden />
          {t.langkahSebelum}
        </button>
        <button
          type="button"
          disabled={!nextSlot}
          onClick={() => setIndex((i) => Math.min(slots.length - 1, i + 1))}
          aria-label={`${t.langkahSeterusnyaAria}${
            nextSlot ? `: ${slotLabel(nextSlot.slot)}` : ""
          }`}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-lg font-semibold text-teal-900 hover:bg-teal-50 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          {t.langkahSeterusnya}
          <ChevronRight className="h-6 w-6" strokeWidth={2.5} aria-hidden />
        </button>
      </nav>
      {!nextSlot && (
        <p className="mt-2 text-center text-base font-semibold text-teal-800">
          {t.langkahTerakhir}
        </p>
      )}

      <h2
        ref={headingRef}
        id="one-step-heading"
        tabIndex={-1}
        className="font-display mt-4 text-3xl font-bold text-teal-900 focus:outline-none"
      >
        {t.langkahCount
          .replace("{n}", String(safeIndex + 1))
          .replace("{total}", String(slots.length))
          .replace("{slot}", slotLabel(slot.slot))}
      </h2>
      {slot.waktuCadangan && (
        <p className="tabular-nums mt-1 text-2xl font-semibold text-teal-900">
          {slot.waktuCadangan}
        </p>
      )}

      <RoutineCueField
        rekodId={rekod.id}
        slot={slot.slot}
        cue={rekod.rutin?.[slot.slot] ?? null}
        editable={false}
      />

      {slot.peringatan && (
        <p className="mt-3 flex items-start gap-2 text-xl leading-relaxed text-teal-900">
          <CircleCheck
            className="mt-1 h-7 w-7 shrink-0 text-teal-700"
            strokeWidth={2.5}
            aria-hidden
          />
          <span>{slot.peringatan}</span>
        </p>
      )}

      <ul className="mt-3 space-y-3">
        {slot.ubat.map((u) => {
          const terangan = rekod.jadual.teranganUbat[u.id];
          const recordedInstruction =
            itemById.get(u.id)?.arahan?.trim() || null;
          return (
            <li
              key={u.id}
              className="rounded-xl border-2 border-teal-800/20 bg-teal-50 px-4 py-5"
            >
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-2xl font-semibold leading-snug text-teal-900">
                <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                  {u.namaLabel}
                </span>
                <span className="font-bold tabular-nums text-teal-900">
                  {u.dos}
                </span>
              </p>
              {u.warnaBentuk && (
                <p className="mt-1 text-lg text-gray-600">{u.warnaBentuk}</p>
              )}
              {recordedInstruction && (
                <p className="mt-1 text-lg leading-relaxed text-teal-900">
                  <span className="font-semibold">
                    {t.recordedInstruction}:
                  </span>{" "}
                  {recordedInstruction}
                </p>
              )}
              {terangan?.fungsiMudah && (
                <div className="mt-2">
                  <p className="text-base font-semibold text-teal-800">
                    {t.fungsi}
                  </p>
                  <p className="text-lg leading-relaxed text-gray-700">
                    {terangan.fungsiMudah}
                  </p>
                </div>
              )}
              {terangan?.tips && (
                <div className="mt-2">
                  <p className="text-base font-semibold text-teal-800">
                    {t.tips}
                  </p>
                  <p className="text-lg leading-relaxed text-gray-700">
                    {terangan.tips}
                  </p>
                </div>
              )}
              {terangan?.amaran && (
                <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border-2 border-amber-500 bg-amber-50 p-3">
                  <div className="min-w-0 flex-1 text-left">
                    <p className="text-base font-semibold text-amber-800">
                      {t.amaran}
                    </p>
                    <p className="text-lg leading-relaxed text-amber-900">
                      {terangan.amaran}
                    </p>
                  </div>
                  <TriangleAlert
                    className="mr-0.5 h-8 w-8 shrink-0 text-amber-600"
                    strokeWidth={2.5}
                    aria-hidden
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-5 rounded-xl border-2 border-green-800/40 bg-green-50 p-4">
        <h3 className="font-display text-xl font-bold text-green-900">
          {t.semakanSatuLangkahHeading}
        </h3>

        {checkInPhase === "loading" && (
          <p
            role="status"
            aria-live="polite"
            className="mt-2 text-lg text-teal-800"
          >
            {t.semakanLoading}
          </p>
        )}

        {checkInPhase === "error" && (
          <div
            role="alert"
            className="mt-2 flex flex-wrap items-center gap-2 text-lg font-semibold text-red-800"
          >
            <span>
              {checkInErrorKind === "expired"
                ? t.sessionTamat
                : t.semakanLoadGagal}
            </span>
            {checkInErrorKind === "expired" ? (
              <button
                type="button"
                onClick={onExpired}
                className="min-h-[44px] px-2 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.logMasukSemula}
              </button>
            ) : (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[44px] px-2 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.semakanRetry}
              </button>
            )}
          </div>
        )}

        {checkInPhase === "ready" && (
          <button
            type="button"
            onClick={() => onToggleSlot(slot.slot)}
            aria-pressed={Boolean(taken)}
            disabled={checkInBusy}
            className={`mt-2 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl border-2 px-6 py-3 text-xl font-bold shadow-[3px_3px_0_0_rgba(21,128,61,0.35)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-900 ${
              taken
                ? "border-green-900 bg-green-700 text-white"
                : "border-green-800 bg-white text-green-900 hover:bg-green-100"
            }`}
          >
            <Check className="h-8 w-8" strokeWidth={3} aria-hidden />
            {taken
              ? `${t.sudahMakan} · ${t.ditandaPada} ${takenTime}`
              : t.oneStepCheckInAction}
          </button>
        )}

        {visibleNotice && (
          <p
            role="status"
            aria-live="polite"
            className="mt-3 rounded-lg border-2 border-green-700 bg-white p-3 text-lg font-semibold text-green-900"
          >
            {visibleNotice.kind === "taken"
              ? t.semakanTakenNotice
                  .replace("{slot}", slotLabel(visibleNotice.slot))
                  .replace("{time}", noticeTime ?? "")
              : t.semakanRemovedNotice.replace(
                  "{slot}",
                  slotLabel(visibleNotice.slot),
                )}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onExit}
        className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
      >
        <List className="h-5 w-5" strokeWidth={2.5} aria-hidden />
        {t.kembaliJadualPenuh}
      </button>
    </section>
  );
}

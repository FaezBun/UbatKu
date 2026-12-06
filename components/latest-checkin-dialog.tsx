"use client";

// EXP-03 — "Dah tanda tadi?" read-only lookup. Shows the latest saved
// Pengambilan row for one slot. It never checks anything off and never claims
// a medicine was swallowed; empty/error states are explicit.
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { History, X } from "lucide-react";
import { signOut } from "next-auth/react";
import { useLang } from "./lang-provider";
import { formatTarikh, formatMasaDiambil } from "@/lib/format";
import type { Pengambilan, PengambilanListResponse } from "@/shared/types";

type LookupState =
  | { kind: "loading" }
  | { kind: "empty" }
  | { kind: "ready"; pengambilan: Pengambilan }
  | { kind: "expired" }
  | { kind: "notfound" }
  | { kind: "failed" };

/** Latest saved check-in by patient day, then by tick time for a tie. */
function latestForSlot(rows: Pengambilan[], slot: string): Pengambilan | null {
  let latest: Pengambilan | null = null;
  for (const row of rows) {
    if (row.slot !== slot) continue;
    if (
      !latest ||
      row.tarikh > latest.tarikh ||
      (row.tarikh === latest.tarikh && row.diambilPada > latest.diambilPada)
    ) {
      latest = row;
    }
  }
  return latest;
}

export function LatestCheckinDialog({
  open,
  id,
  patientName,
  slot,
  slotLabel,
  onClose,
}: {
  open: boolean;
  id: string;
  patientName: string;
  slot: string;
  slotLabel: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  // Chromium can let Tab move to <body> even while a native modal dialog is
  // open; keep the keyboard focus inside the panel explicitly.
  const trapFocus = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const dialog = ref.current;
    if (!dialog) return;
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLButtonElement>("button:not([disabled])"),
    );
    if (focusable.length === 0) return;
    event.preventDefault();
    const index = focusable.indexOf(
      document.activeElement as HTMLButtonElement,
    );
    const next =
      index === -1
        ? event.shiftKey
          ? focusable.length - 1
          : 0
        : index + (event.shiftKey ? -1 : 1);
    focusable[(next + focusable.length) % focusable.length].focus();
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={handleBackdrop}
      onKeyDown={trapFocus}
      aria-labelledby={titleId}
      aria-modal="true"
      className="m-auto w-[min(94vw,460px)] rounded-2xl border-2 border-teal-900 bg-white p-0 backdrop:bg-black/70 print:hidden"
    >
      {open && (
        <LatestCheckinBody
          id={id}
          patientName={patientName}
          slot={slot}
          slotLabel={slotLabel}
          titleId={titleId}
          onClose={onClose}
        />
      )}
    </dialog>
  );
}

function LatestCheckinBody({
  id,
  patientName,
  slot,
  slotLabel,
  titleId,
  onClose,
}: {
  id: string;
  patientName: string;
  slot: string;
  slotLabel: string;
  titleId: string;
  onClose: () => void;
}) {
  const { lang, t } = useLang();
  const [state, setState] = useState<LookupState>({ kind: "loading" });
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const run = async () => {
      try {
        const response = await fetch(`/api/rekod/${id}/pengambilan`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (cancelled) return;
        if (response.status === 401) {
          setState({ kind: "expired" });
          return;
        }
        if (response.status === 404) {
          setState({ kind: "notfound" });
          return;
        }
        if (!response.ok) {
          setState({ kind: "failed" });
          return;
        }
        const data = (await response.json()) as PengambilanListResponse;
        if (cancelled) return;
        const latest = latestForSlot(data.pengambilan ?? [], slot);
        setState(
          latest ? { kind: "ready", pengambilan: latest } : { kind: "empty" },
        );
      } catch {
        if (!cancelled) setState({ kind: "failed" });
      }
    };

    void run();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [id, slot, retryNonce]);

  const retry = () => {
    setState({ kind: "loading" });
    setRetryNonce((n) => n + 1);
  };

  return (
    <div className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id={titleId}
            className="font-display flex items-center gap-2 text-xl font-bold text-teal-900"
          >
            <History
              className="h-5 w-5 shrink-0"
              strokeWidth={2.5}
              aria-hidden
            />
            {t.latestCheckinTitle}
          </h2>
          <p className="mt-1 break-words text-base text-teal-900 [overflow-wrap:anywhere]">
            <span className="font-semibold">{t.semakPatient}:</span>{" "}
            {patientName}
          </p>
          <p className="text-base text-teal-900">
            <span className="font-semibold">{t.latestCheckinSlot}:</span>{" "}
            {slotLabel}
          </p>
        </div>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label={t.tutup}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-teal-800 bg-white text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          <X className="h-6 w-6" strokeWidth={2.5} aria-hidden />
        </button>
      </div>

      <div className="mt-4 border-t-2 border-teal-900/15 pt-4">
        <div role="status" aria-live="polite" aria-atomic="true">
          {state.kind === "loading" && (
            <p className="text-lg text-teal-900">{t.latestCheckinLoading}</p>
          )}
          {state.kind === "ready" && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-lg">
              <dt className="font-semibold text-teal-900">{t.date}:</dt>
              <dd className="tabular-nums text-gray-900">
                {formatTarikh(state.pengambilan.tarikh)}
              </dd>
              <dt className="font-semibold text-teal-900">{t.ditandaPada}:</dt>
              <dd className="tabular-nums text-gray-900">
                {formatMasaDiambil(state.pengambilan.diambilPada, lang)}
              </dd>
            </dl>
          )}
          {state.kind === "empty" && (
            <p className="text-lg leading-relaxed text-gray-800">
              {t.latestCheckinEmpty}
            </p>
          )}
        </div>
        {state.kind === "expired" && (
          <div role="alert" className="text-lg leading-relaxed text-red-800">
            <p>{t.sessionTamat}</p>
            <button
              type="button"
              onClick={() => signOut({ redirectTo: "/?mode=login" })}
              className="mt-3 min-h-[44px] rounded-xl border-2 border-teal-800 bg-teal-700 px-5 py-3 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              {t.logMasukSemula}
            </button>
          </div>
        )}
        {state.kind === "notfound" && (
          <p role="alert" className="text-lg leading-relaxed text-red-800">
            {t.recordNotFound}
          </p>
        )}
        {state.kind === "failed" && (
          <div role="alert" className="text-lg leading-relaxed text-red-800">
            <p>{t.latestCheckinLoadFailed}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-3 min-h-[44px] rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              {t.cubaLagi}
            </button>
          </div>
        )}
      </div>

      <p className="mt-4 text-sm leading-relaxed text-gray-600">
        {t.latestCheckinNote}
      </p>
    </div>
  );
}

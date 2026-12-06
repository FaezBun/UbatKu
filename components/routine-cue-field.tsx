"use client";

// EXP-04 — optional routine context beside a confirmed schedule slot.
// This is deliberately display-only: it never changes waktuCadangan,
// peringatan, check-in, exports or AI output. The note "Bukan arahan doktor"
// is always shown with the cue so it cannot be mistaken for a prescription.
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { signOut } from "next-auth/react";
import { NotebookPen, Pencil, Trash2, X } from "lucide-react";
import { useLang } from "./lang-provider";
import { inputCls } from "@/lib/ui";
import type { RutinUpdateResponse } from "@/shared/types";

type ErrorKind = "expired" | "notfound" | "failed" | null;

export function RoutineCueField({
  rekodId,
  slot,
  cue,
  editable = true,
  onSaved,
}: {
  rekodId: string;
  slot: string;
  cue?: string | null;
  editable?: boolean;
  onSaved?: (slot: string, cue: string | null) => void;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(cue?.trim() ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<ErrorKind>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [showCardError, setShowCardError] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const inputId = useId();
  const hintId = useId();
  const slotLabel = t.slots[slot.toLowerCase()] ?? slot;
  const currentCue = cue?.trim() ?? "";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (saving) return;
    if (event.target === event.currentTarget) setOpen(false);
  };

  const trapFocus = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const dialog = dialogRef.current;
    if (!dialog) return;
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        "textarea:not([disabled]), input:not([disabled]), button:not([disabled])",
      ),
    );
    if (focusable.length === 0) return;
    event.preventDefault();
    const index = focusable.indexOf(document.activeElement as HTMLElement);
    const next =
      index === -1
        ? event.shiftKey
          ? focusable.length - 1
          : 0
        : index + (event.shiftKey ? -1 : 1);
    focusable[(next + focusable.length) % focusable.length].focus();
  };

  const openEditor = () => {
    setValue(currentCue);
    setError(null);
    setErrorKind(null);
    setShowCardError(false);
    setStatus(null);
    setOpen(true);
  };

  const saveCue = async (
    nextCue: string | null,
    source: "dialog" | "card" = "dialog",
  ) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    setErrorKind(null);
    setShowCardError(false);
    try {
      const response = await fetch(`/api/rekod/${rekodId}/rutin`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slot, cue: nextCue }),
      });
      if (response.status === 401) {
        setErrorKind("expired");
        setError(t.sessionTamat);
        setShowCardError(source === "card");
        return;
      }
      if (response.status === 404) {
        setErrorKind("notfound");
        setError(t.recordNotFound);
        setShowCardError(source === "card");
        return;
      }
      if (!response.ok) {
        setErrorKind("failed");
        setError(
          nextCue === null ? t.routineCueDeleteError : t.routineCueError,
        );
        setShowCardError(source === "card");
        return;
      }
      const data = (await response.json()) as RutinUpdateResponse;
      const savedCue = data.cue?.trim() || null;
      setStatus(savedCue ? t.routineCueSaved : t.routineCueRemoved);
      onSaved?.(slot, savedCue);
      setOpen(false);
      // The edit/add trigger may be replaced when the card appears/disappears.
      // Move focus to the stable replacement after the parent re-renders.
      const focusTarget = savedCue ? editRef : addRef;
      window.setTimeout(() => focusTarget.current?.focus(), 0);
    } catch {
      setErrorKind("failed");
      setError(nextCue === null ? t.routineCueDeleteError : t.routineCueError);
      setShowCardError(source === "card");
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    const normalized = value.trim();
    if (normalized.length > 120) {
      setErrorKind("failed");
      setError(t.routineCueMax);
      inputRef.current?.focus();
      return;
    }
    void saveCue(normalized || null);
  };

  if (!currentCue && !editable) return null;

  return (
    <>
      {currentCue && (
        <div className="mt-2 rounded-lg border-2 border-dashed border-teal-700/40 bg-white px-3 py-2 print:break-inside-avoid">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="break-words text-base leading-relaxed text-teal-900 [overflow-wrap:anywhere]">
                <span className="font-semibold">{t.routineCueTitle}:</span>{" "}
                {currentCue}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-gray-600">
                {t.routineCueNotDoctor}
              </p>
            </div>
            {editable && (
              <div className="flex shrink-0 items-center gap-1 print:hidden">
                <button
                  ref={editRef}
                  type="button"
                  onClick={openEditor}
                  disabled={saving}
                  aria-haspopup="dialog"
                  aria-label={`${t.routineCueEdit}: ${t.routineCueTitle} — ${slotLabel}`}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-teal-800 hover:bg-teal-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  <Pencil className="h-5 w-5" strokeWidth={2.5} aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => void saveCue(null, "card")}
                  disabled={saving}
                  aria-label={`${t.routineCueRemove}: ${t.routineCueTitle} — ${slotLabel}`}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-red-700 hover:bg-red-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
                >
                  <Trash2 className="h-5 w-5" strokeWidth={2.5} aria-hidden />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {editable && !currentCue && (
        <button
          ref={addRef}
          type="button"
          onClick={openEditor}
          aria-haspopup="dialog"
          className="mt-2 inline-flex min-h-[44px] items-center gap-2 text-base font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 print:hidden"
        >
          <NotebookPen className="h-5 w-5" strokeWidth={2.5} aria-hidden />
          {t.routineCueAdd}
        </button>
      )}

      {showCardError && error && (
        <div role="alert" className="mt-2 text-base text-red-800 print:hidden">
          <p>{error}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {errorKind === "expired" ? (
              <button
                type="button"
                onClick={() => signOut({ redirectTo: "/?mode=login" })}
                className="min-h-[44px] rounded-xl border-2 border-teal-800 bg-teal-700 px-5 py-3 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.logMasukSemula}
              </button>
            ) : errorKind === "failed" ? (
              <button
                type="button"
                onClick={() => void saveCue(null, "card")}
                disabled={saving}
                className="min-h-[44px] rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.cubaLagi}
              </button>
            ) : null}
          </div>
        </div>
      )}

      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>

      {editable && (
        <dialog
          ref={dialogRef}
          onClose={() => setOpen(false)}
          onCancel={(event) => {
            if (saving) event.preventDefault();
          }}
          onClick={handleBackdrop}
          onKeyDown={trapFocus}
          aria-labelledby={titleId}
          aria-describedby={hintId}
          aria-modal="true"
          className="m-auto w-[min(94vw,480px)] rounded-2xl border-2 border-teal-900 bg-white p-0 backdrop:bg-black/70 print:hidden"
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
            className="p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="font-display flex items-center gap-2 text-lg font-bold leading-snug text-teal-900 sm:text-xl"
                >
                  <NotebookPen
                    className="h-5 w-5 shrink-0"
                    strokeWidth={2.5}
                    aria-hidden
                  />
                  {t.routineCueTitle} · {slotLabel}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-gray-600">
                  {t.routineCueNotDoctor}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={saving}
                aria-label={t.tutup}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-teal-800 bg-white text-teal-900 hover:bg-teal-50 disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                <X className="h-6 w-6" strokeWidth={2.5} aria-hidden />
              </button>
            </div>

            <label
              htmlFor={inputId}
              className="mt-4 mb-1 block text-base font-semibold text-teal-900"
            >
              {t.routineCueFieldLabel}
            </label>
            <textarea
              ref={inputRef}
              id={inputId}
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                if (error) {
                  setError(null);
                  setErrorKind(null);
                }
              }}
              onKeyDown={(event) => {
                // Wrap visually; keep the stored cue single-line. Enter saves
                // instead of inserting a newline (the API rejects controls).
                if (event.key === "Enter") {
                  event.preventDefault();
                  submit();
                }
              }}
              rows={4}
              maxLength={120}
              autoComplete="off"
              placeholder={t.routineCuePlaceholder}
              aria-describedby={hintId}
              disabled={saving}
              className={`${inputCls} resize-none`}
            />
            <p id={hintId} className="mt-1 text-sm text-gray-600">
              {t.routineCueMax}
            </p>

            {error && (
              <div role="alert" className="mt-3 text-base text-red-800">
                <p>{error}</p>
                {errorKind === "expired" && (
                  <button
                    type="button"
                    onClick={() => signOut({ redirectTo: "/?mode=login" })}
                    className="mt-2 min-h-[44px] rounded-xl border-2 border-teal-800 bg-teal-700 px-5 py-3 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                  >
                    {t.logMasukSemula}
                  </button>
                )}
              </div>
            )}

            <div className="mt-4">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] w-full rounded-xl border-2 border-teal-800 bg-teal-700 px-4 py-2 text-base font-semibold text-white hover:bg-teal-800 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {saving ? t.routineCueSaving : t.routineCueSave}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}

"use client";

// UbatKu — styled confirmation dialog. Native <dialog> gives Escape, a focus
// trap and focus restoration; the card follows the app's teal/amber language
// instead of the browser's window.confirm. Used for reversible check-off
// removal and for removing a scan photo.
import { useEffect, useId, useRef } from "react";
import type { KeyboardEvent } from "react";

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const confirmedRef = useRef(false);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) confirmedRef.current = false;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleConfirm = () => {
    confirmedRef.current = true;
    onConfirm();
  };

  const handleClose = () => {
    // A successful confirm closes the native dialog; that close event must
    // not also fire onCancel (callers are idempotent, but the contract is
    // clearer if cancel only means "dismissed without confirming").
    if (confirmedRef.current) {
      confirmedRef.current = false;
      return;
    }
    onCancel();
  };

  const trapFocus = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== "Tab") return;
    const dialog = ref.current;
    if (!dialog) return;
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLButtonElement>("button:not([disabled])"),
    );
    if (focusable.length < 2) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <dialog
      ref={ref}
      onClose={handleClose}
      onKeyDown={trapFocus}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      className="m-auto w-[min(92vw,420px)] rounded-2xl border-2 border-teal-900 bg-white p-0 backdrop:bg-black/70 print:hidden"
    >
      <div className="p-5">
        <h2
          id={titleId}
          className="font-display text-xl font-bold text-teal-900"
        >
          {title}
        </h2>
        <p id={bodyId} className="mt-2 text-lg leading-relaxed text-gray-800">
          {body}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="min-h-[44px] flex-1 rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="min-h-[44px] flex-1 rounded-xl border-2 border-red-900 bg-red-700 px-5 py-3 text-base font-semibold text-white shadow-[3px_3px_0_0_rgba(153,27,27,0.35)] transition-transform hover:bg-red-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

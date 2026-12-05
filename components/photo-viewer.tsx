"use client";

// UbatKu — FE-03 photo viewer: native <dialog> modal (Escape works, focus
// returns to the trigger automatically) with button zoom + native scrolling.
// Zoom buttons (not pinch gestures) keep it operable with one pointer, and
// browser magnification stays available (WCAG 2.5.1 / viewport zoom).
import { useEffect, useRef, useState } from "react";
import { Minus, Plus, RotateCcw, X } from "lucide-react";
import { useLang } from "./lang-provider";

export function PhotoViewer({
  src,
  alt,
  open,
  onClose,
}: {
  src: string;
  alt: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLang();
  const ref = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setZoom(1);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={t.photoTitle}
      onClose={onClose}
      className="m-auto w-[min(94vw,900px)] rounded-2xl border-2 border-teal-900 bg-white p-0 backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between gap-3 border-b-2 border-teal-900/15 px-4 py-3">
        <h2 className="font-display text-xl font-bold text-teal-900">
          {t.photoTitle}
        </h2>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-teal-800 bg-white px-4 py-2 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          <X className="h-5 w-5" strokeWidth={2.5} aria-hidden />{" "}
          {t.closeViewer}
        </button>
      </div>
      <div className="flex items-center justify-center gap-2 border-b-2 border-teal-900/15 px-4 py-2">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(1, z - 0.5))}
          disabled={zoom <= 1}
          aria-label={t.zoomOut}
          className="min-h-11 min-w-11 rounded-lg border-2 border-teal-800/70 bg-white p-3 text-teal-900 hover:bg-teal-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          <Minus className="h-5 w-5" strokeWidth={2.5} aria-hidden />
        </button>
        <span className="min-w-14 text-center text-base font-semibold tabular-nums text-teal-900">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(4, z + 0.5))}
          disabled={zoom >= 4}
          aria-label={t.zoomIn}
          className="min-h-11 min-w-11 rounded-lg border-2 border-teal-800/70 bg-white p-3 text-teal-900 hover:bg-teal-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          disabled={zoom === 1}
          aria-label={t.resetZoom}
          className="min-h-11 min-w-11 rounded-lg border-2 border-teal-800/70 bg-white p-3 text-teal-900 hover:bg-teal-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          <RotateCcw className="h-5 w-5" strokeWidth={2.5} aria-hidden />
        </button>
      </div>
      {/* Focusable scroll region: arrow keys pan once zoomed in. */}
      <div
        tabIndex={0}
        role="region"
        aria-label={t.photoTitle}
        className="max-h-[72vh] overflow-auto p-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
      >
        {src && (
          <img
            src={src}
            alt={alt}
            style={{ width: `${zoom * 100}%` }}
            className="mx-auto block max-w-none rounded-lg"
          />
        )}
      </div>
    </dialog>
  );
}

"use client";

// FE-11 — compact, manual Home tips. One tip at a time; no autoplay.
// Horizontal pointer swipes are detected on a `touch-pan-y` surface so a
// vertical drag still scrolls the page normally.
import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLang } from "@/components/lang-provider";

export function HomeTips({
  index,
  onChange,
}: {
  index: number;
  onChange: (next: number) => void;
}) {
  const { t } = useLang();
  const tips = [
    { title: t.tipReopenTitle, body: t.tipReopenBody },
    { title: t.tipSampleTitle, body: t.tipSampleBody },
    { title: t.tipLanguageTitle, body: t.tipLanguageBody },
  ];
  const current = tips[index] ?? tips[0];
  const startRef = useRef<{ x: number; y: number } | null>(null);

  const move = (delta: number) => {
    onChange((index + delta + tips.length) % tips.length);
  };

  return (
    <section
      aria-label={t.tipsLabel}
      className="rounded-2xl border-2 border-teal-900/80 bg-white p-4 shadow-[4px_4px_0_0_rgba(19,78,74,0.12)]"
    >
      <div
        className="touch-pan-y select-none"
        onPointerDown={(event) => {
          startRef.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerCancel={() => {
          startRef.current = null;
        }}
        onPointerUp={(event) => {
          const start = startRef.current;
          startRef.current = null;
          if (!start) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
            move(dx < 0 ? 1 : -1);
          }
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0" aria-live="polite">
            <p className="text-sm font-semibold uppercase tracking-wide text-teal-700">
              {t.tipsLabel}
            </p>
            <h2 className="font-display mt-1 text-lg font-bold text-teal-900">
              {current.title}
            </h2>
            <p className="mt-1 text-base leading-relaxed text-gray-700">
              {current.body}
            </p>
          </div>
          <span
            className="shrink-0 rounded-full border-2 border-teal-800 bg-teal-50 px-2.5 py-0.5 text-sm font-bold tabular-nums text-teal-900"
            aria-label={`${index + 1} / ${tips.length}`}
          >
            {index + 1}/{tips.length}
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => move(-1)}
            aria-label={t.tipPrev}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border-2 border-teal-800 bg-white px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <ChevronLeft
              className="h-5 w-5 shrink-0"
              strokeWidth={2.5}
              aria-hidden
            />
            {t.tipPrev}
          </button>
          <button
            type="button"
            onClick={() => move(1)}
            aria-label={t.tipNext}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border-2 border-teal-800 bg-white px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            {t.tipNext}
            <ChevronRight
              className="h-5 w-5 shrink-0"
              strokeWidth={2.5}
              aria-hidden
            />
          </button>
        </div>
      </div>
    </section>
  );
}

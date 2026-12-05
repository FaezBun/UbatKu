"use client";

// UbatKu — 3-step progress (Gambar → Semak → Jadual) shown during the scan
// flow. Follows W3C COGA "Make Each Step Clear": completed / current / pending
// are distinguished by shape AND text (✓, number, muted), the current step
// carries aria-current="step", and each step's accessible name states
// "Langkah N daripada 3" so screen readers announce progress.
import { useLang } from "./lang-provider";

export function StepProgress({ current }: { current: 1 | 2 | 3 }) {
  const { lang, t } = useLang();
  const steps = [
    { n: 1, label: t.stepGambar },
    { n: 2, label: t.stepSemak },
    { n: 3, label: t.stepJadual },
  ];
  const prefix = lang === "bm" ? "Langkah" : "Step";
  const of = lang === "bm" ? "daripada" : "of";

  return (
    <ol
      className="mt-4 flex items-center justify-between gap-1"
      aria-label={
        lang === "bm" ? "Kemajuan imbasan ubat" : "Medicine scan progress"
      }
    >
      {steps.map((s) => {
        const state =
          s.n < current ? "done" : s.n === current ? "current" : "todo";
        return (
          <li
            key={s.n}
            aria-current={state === "current" ? "step" : undefined}
            aria-label={`${prefix} ${s.n} ${of} 3: ${s.label}`}
            className="flex min-w-0 items-center gap-1.5"
          >
            <span
              aria-hidden
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 text-base font-bold ${
                state === "done"
                  ? "border-teal-600 bg-teal-600 text-white"
                  : state === "current"
                    ? "border-teal-600 bg-white text-teal-800"
                    : "border-teal-200 bg-white text-gray-500"
              }`}
            >
              {state === "done" ? "✓" : s.n}
            </span>
            <span
              className={`whitespace-nowrap text-lg font-semibold ${
                state === "todo" ? "text-gray-500" : "text-teal-900"
              }`}
            >
              {s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

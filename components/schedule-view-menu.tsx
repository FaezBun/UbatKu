"use client";

// Compact view menu for the daily schedule: one-step mode and the weekly
// checklist share one disclosure so the top bar does not become a row of
// competing buttons. It is a simple labelled disclosure, not an ARIA menu
// contract, so Tab/Enter work without custom arrow-key handling.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ListChecks, ListOrdered } from "lucide-react";
import { useLang } from "@/components/lang-provider";

export function ScheduleViewMenu({
  id,
  oneStep,
  oneStepAvailable,
  onToggleOneStep,
}: {
  id: string;
  oneStep: boolean;
  oneStepAvailable: boolean;
  onToggleOneStep: () => void;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !toggleRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="relative ml-auto">
      <button
        ref={toggleRef}
        id="schedule-view-toggle"
        type="button"
        aria-label={t.pilihanPaparan}
        aria-expanded={open}
        aria-controls="schedule-view-menu"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-lg font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.3)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
      >
        {t.pilihanPaparan}
        <ChevronDown
          className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`}
          strokeWidth={2.5}
          aria-hidden
        />
      </button>

      {open && (
        <div
          ref={panelRef}
          id="schedule-view-menu"
          role="group"
          aria-label={t.pilihanPaparan}
          className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-xl border-2 border-teal-800 bg-white shadow-[4px_4px_0_0_rgba(19,78,74,0.2)]"
        >
          {oneStepAvailable && (
            <button
              type="button"
              aria-pressed={oneStep}
              onClick={() => {
                onToggleOneStep();
                close();
                requestAnimationFrame(() => toggleRef.current?.focus());
              }}
              className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-left text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-teal-900"
            >
              <ListOrdered className="h-5 w-5" strokeWidth={2.5} aria-hidden />
              <span className="min-w-0 flex-1">{t.modSatuLangkah}</span>
              {oneStep && (
                <Check
                  className="h-5 w-5 text-green-700"
                  strokeWidth={3}
                  aria-hidden
                />
              )}
            </button>
          )}
          <Link
            href={`/jadual/${id}/semak`}
            onClick={close}
            className="flex min-h-[48px] w-full items-center gap-3 border-t-2 border-teal-900/10 px-4 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-teal-900"
          >
            <ListChecks className="h-5 w-5" strokeWidth={2.5} aria-hidden />
            {t.semakLink}
          </Link>
        </div>
      )}
    </div>
  );
}

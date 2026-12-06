"use client";

// Select-only record picker with the same field/chevron/panel geometry as the
// Scan PatientPicker. It does not allow free text or record creation.
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, UserRound } from "lucide-react";
import { inputCls } from "@/lib/ui";

type Option = { id: string; label: string };

export function RecordSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: Option[];
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = options.find((option) => option.id === value);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && !rootRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (
            event.key === "ArrowDown" ||
            event.key === "Enter" ||
            event.key === " "
          ) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={`${inputCls} flex items-center text-left`}
        style={{ paddingRight: "3.25rem" }}
      >
        <span className="min-w-0 truncate">
          {selected?.label ?? options[0]?.label ?? ""}
        </span>
      </button>
      <span
        aria-hidden
        className="pointer-events-none absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-teal-800"
      >
        <ChevronDown
          className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`}
          strokeWidth={2.5}
        />
      </span>

      {open && (
        <div
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-xl border-2 border-teal-800 bg-white shadow-[4px_4px_0_0_rgba(19,78,74,0.2)]"
        >
          <p className="border-b-2 border-teal-900/10 bg-teal-50 px-4 py-2 text-sm font-semibold uppercase tracking-wide text-teal-800">
            {label}
          </p>
          {options.map((option) => {
            const active = option.id === value;
            return (
              <button
                key={option.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => choose(option.id)}
                className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-left text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-teal-900"
              >
                <UserRound
                  className="h-5 w-5 shrink-0 text-teal-700"
                  strokeWidth={2.5}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {active && (
                  <Check
                    className="h-5 w-5 shrink-0 text-green-700"
                    strokeWidth={3}
                    aria-hidden
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

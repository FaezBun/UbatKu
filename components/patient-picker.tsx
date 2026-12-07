"use client";

// UbatKu — patient name combobox. Free text stays allowed (a new patient must
// not be blocked), while the existing names appear in a filtered dropdown.
// Native ARIA combobox pattern: focus stays in the input, Arrow keys move the
// active option, Enter selects, Escape/outside click closes. No extra deps.
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, UserRound } from "lucide-react";
import { hintCls, inputCls, labelCls } from "@/lib/ui";

export function PatientPicker({
  id,
  label,
  value,
  onChange,
  onPick,
  options,
  placeholder,
  hint,
  showListLabel,
  existingLabel,
  noMatchLabel,
  disabled = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Fired when the user chooses an existing patient from the list, so the
   * caller knows WHICH record was picked (the name alone cannot identify
   * one). Typing free text never fires this. */
  onPick?: (option: { id: string; label: string }) => void;
  options: { id: string; label: string }[];
  placeholder: string;
  hint?: string;
  showListLabel: string;
  existingLabel: string;
  noMatchLabel: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [active, setActive] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = `${id}-listbox`;
  const hintId = `${id}-hint`;

  const isOpen = open && !disabled;
  const query = value.trim().toLowerCase();
  const matches =
    typing && query
      ? options.filter((option) => option.label.toLowerCase().includes(query))
      : options;
  const activeOption = active >= 0 && active < matches.length ? active : -1;

  // Close when the pointer lands outside the combobox.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen]);

  // Keep the keyboard-active option inside the scrollable list viewport.
  useEffect(() => {
    if (!isOpen || activeOption < 0) return;
    const option = listRef.current?.querySelector<HTMLElement>(
      `#${id}-option-${activeOption}`,
    );
    option?.scrollIntoView({ block: "nearest" });
  }, [activeOption, isOpen, id]);

  const selectOption = (option: { id: string; label: string }) => {
    onChange(option.label);
    onPick?.(option);
    setOpen(false);
    setTyping(false);
    setActive(-1);
    inputRef.current?.focus();
  };

  const closeOnBlur = (event: React.FocusEvent) => {
    if (!wrapperRef.current?.contains(event.relatedTarget as Node)) {
      setOpen(false);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        setOpen(true);
        setActive(matches.length > 0 ? 0 : -1);
      } else {
        setActive(activeOption + 1 >= matches.length ? 0 : activeOption + 1);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        setOpen(true);
        setActive(matches.length > 0 ? matches.length - 1 : -1);
      } else {
        setActive(activeOption <= 0 ? matches.length - 1 : activeOption - 1);
      }
    } else if (event.key === "Enter") {
      if (isOpen) {
        event.preventDefault();
        if (activeOption >= 0) selectOption(matches[activeOption]);
        else setOpen(false);
      }
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div>
      <label className={labelCls} htmlFor={id}>
        {label}
      </label>
      <div ref={wrapperRef} className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          disabled={disabled}
          aria-expanded={isOpen}
          aria-controls={isOpen ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            isOpen && activeOption >= 0
              ? `${id}-option-${activeOption}`
              : undefined
          }
          aria-describedby={hint ? hintId : undefined}
          className={`${inputCls} disabled:bg-gray-50 disabled:text-gray-600`}
          style={{ paddingRight: "3.25rem" }}
          placeholder={placeholder}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setTyping(true);
            setOpen(true);
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
          onBlur={closeOnBlur}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={showListLabel}
          title={showListLabel}
          aria-controls={isOpen ? listId : undefined}
          aria-expanded={isOpen}
          onClick={() => {
            setOpen((current) => !current);
            // Reopening a chosen name shows everyone; reopening a partial
            // query keeps the filter the user was working with.
            if (options.some((option) => option.label === value))
              setTyping(false);
            setActive(-1);
            inputRef.current?.focus();
          }}
          onBlur={closeOnBlur}
          className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronDown
            className={`h-5 w-5 transition-transform ${isOpen ? "rotate-180" : ""}`}
            strokeWidth={2.5}
            aria-hidden
          />
        </button>

        {isOpen && (
          <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-xl border-2 border-teal-800 bg-white shadow-[4px_4px_0_0_rgba(19,78,74,0.2)]">
            <p className="border-b-2 border-teal-900/10 bg-teal-50 px-4 py-2 text-sm font-semibold uppercase tracking-wide text-teal-800">
              {existingLabel}
            </p>
            <ul
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label={existingLabel}
              className="max-h-60 overflow-y-auto py-1"
            >
              {matches.length === 0 ? (
                <li
                  role="option"
                  aria-disabled="true"
                  aria-selected="false"
                  className="px-4 py-3 text-sm text-gray-600"
                >
                  {noMatchLabel}
                </li>
              ) : (
                matches.map((option, index) => {
                  const selected = option.label === value;
                  return (
                    <li
                      key={option.id}
                      id={`${id}-option-${index}`}
                      role="option"
                      aria-selected={selected}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectOption(option)}
                      className={`flex min-h-[44px] cursor-pointer items-center gap-2 px-4 py-2 text-left text-base hover:bg-teal-50 ${
                        selected
                          ? "bg-teal-100 font-semibold text-teal-900"
                          : "text-gray-900"
                      } ${
                        index === activeOption
                          ? "bg-teal-100 ring-2 ring-inset ring-teal-700"
                          : ""
                      }`}
                    >
                      <UserRound
                        className="h-5 w-5 shrink-0 text-teal-700"
                        strokeWidth={2.5}
                        aria-hidden
                      />
                      <span className="min-w-0 break-words">
                        {option.label}
                      </span>
                      {selected && (
                        <Check
                          className="ml-auto h-5 w-5 shrink-0 text-teal-800"
                          strokeWidth={3}
                          aria-hidden
                        />
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>
      {hint && (
        <p id={hintId} className={hintCls}>
          {hint}
        </p>
      )}
    </div>
  );
}

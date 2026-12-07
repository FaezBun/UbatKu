"use client";

// UbatKu — shared record editor: editable medicine items + appointment section.
// Used by the scan flow (before first save) and the sunting flow (editing a
// saved record). Human-in-the-loop is mandatory (FR-03/04): every field is
// editable, and FE-03 adds a per-medicine acknowledgement that is keyed to
// the exact name/dose/frequency content (lib/review.ts) — editing un-checks
// the medicine, a restored draft starts unreviewed, and the wire contract
// stays { extraction, lang }.
import { useState } from "react";
import type { ExtractionResult, Temujanji, UbatItem } from "@/shared/types";
import { newId } from "@/lib/id";
import { itemKey, isValidIsoDate, reviewStatus } from "@/lib/review";
import { inputCls, labelCls } from "@/lib/ui";
import { Calendar, Check, TriangleAlert } from "lucide-react";
import { useLang } from "./lang-provider";

const SLOT_KEYS = ["pagi", "tengah hari", "petang", "malam"] as const;

export function RekodEditor({
  extraction,
  onChange,
  acked = {},
  onAckChange,
  aiIds,
  hasPhoto = false,
  disabled = false,
  title,
}: {
  extraction: ExtractionResult;
  onChange: (next: ExtractionResult) => void;
  /** Acknowledgement state keyed by itemKey (kept by the parent). */
  acked?: Record<string, boolean>;
  onAckChange?: (key: string, value: boolean) => void;
  /** Ids that came from the live AI extraction, when known (scan flow). */
  aiIds?: ReadonlySet<string>;
  /** Source photo present (scan flow only) — affects the compare prompt. */
  hasPhoto?: boolean;
  /** Lock all controls while a submission is in flight. */
  disabled?: boolean;
  /** Optional flow-specific heading (scan vs edit). */
  title?: string;
}) {
  const { t } = useLang();
  // Items added in this session are "entered by you"; a restored draft cannot
  // retrospectively establish provenance, so its items show no origin badge.
  const [manualIds, setManualIds] = useState<Set<string>>(new Set());
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [confirmAppt, setConfirmAppt] = useState(false);
  const status = reviewStatus(extraction, acked);
  const dateMissing =
    extraction.temujanji != null &&
    !isValidIsoDate(extraction.temujanji.tarikh);
  const fieldNames: Record<string, string> = {
    nama: t.medicine,
    dos: t.dose,
    kekerapan: t.freq,
  };

  const updateItem = (index: number, patch: Partial<UbatItem>) => {
    onChange({
      ...extraction,
      items: extraction.items.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    });
  };

  const toggleSlot = (index: number, slot: string) => {
    onChange({
      ...extraction,
      items: extraction.items.map((item, i) => {
        if (i !== index) return item;
        const has = item.masaCadangan.includes(slot);
        const masaCadangan = has
          ? item.masaCadangan.filter((s) => s !== slot)
          : [...item.masaCadangan, slot];
        return { ...item, masaCadangan };
      }),
    });
  };

  const removeItem = (index: number) => {
    onChange({
      ...extraction,
      items: extraction.items.filter((_, i) => i !== index),
    });
  };

  const addItem = () => {
    const id = newId();
    setManualIds((s) => new Set(s).add(id));
    onChange({
      ...extraction,
      items: [
        ...extraction.items,
        {
          id,
          namaLabel: "",
          warnaBentuk: null,
          dos: "",
          kekerapan: "",
          masaCadangan: [],
          arahan: null,
          tempoh: null,
          confidence: "low",
        },
      ],
    });
  };

  const updateTemujanji = (patch: Partial<Temujanji>) => {
    const base: Temujanji = extraction.temujanji ?? {
      tarikh: "",
      masa: null,
      klinik: null,
      doktor: null,
      nota: null,
    };
    onChange({ ...extraction, temujanji: { ...base, ...patch } });
  };

  const clearTemujanji = () => {
    onChange({ ...extraction, temujanji: null });
    setConfirmAppt(false);
    requestAnimationFrame(() =>
      document.getElementById("temujanji-tarikh")?.focus(),
    );
  };

  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-6 border-0 p-0">
      <h2 className="font-display text-lg font-bold text-teal-900">
        {title ?? t.reviewTitle}
      </h2>
      <p className="rounded-lg border-2 border-amber-500 bg-amber-50 p-3 text-base text-amber-900">
        {t.mustReview}
      </p>

      <p className="rounded-lg border-2 border-teal-800/60 bg-teal-50 p-3 text-base font-medium text-teal-900">
        {hasPhoto ? t.comparePhoto : t.compareNoPhoto}
      </p>

      {extraction.amaranKabur.length > 0 && (
        <ul className="space-y-1 rounded-lg border-2 border-amber-500 bg-amber-50 p-3 text-base text-amber-900">
          {extraction.amaranKabur.map((a, i) => (
            <li key={i} className="flex items-start gap-2">
              <TriangleAlert
                className="mt-1 h-5 w-5 shrink-0 text-amber-600"
                strokeWidth={2.5}
                aria-hidden
              />
              <span>{a}</span>
            </li>
          ))}
        </ul>
      )}

      {extraction.items.length > 0 && (
        <p className="text-base text-teal-900" role="status" aria-live="polite">
          <span className="tabular-nums font-semibold">
            {status.ackedCount}/{status.medsCount}
          </span>{" "}
          {status.medsCount === 1 ? t.ubatDisemakSatu : t.ubatDisemak}
        </p>
      )}

      {extraction.items.map((item, i) => {
        const key = itemKey(item);
        const review = status.perItem[i];
        const origin = aiIds
          ? manualIds.has(item.id)
            ? "manual"
            : aiIds.has(item.id)
              ? "ai"
              : "manual"
          : "unknown";
        const showLowConfidence =
          item.confidence === "low" && origin !== "manual";
        const namaMissing = review.missing.includes("nama");
        const dosMissing = review.missing.includes("dos");
        const kekerapanMissing = review.missing.includes("kekerapan");
        const missingText = review.missing.map((m) => fieldNames[m]).join(", ");
        return (
          <div
            key={item.id}
            className={`space-y-3 rounded-xl border-2 bg-white p-4 shadow-[3px_3px_0_0_rgba(19,78,74,0.1)] ${
              showLowConfidence || review.missing.length > 0
                ? "border-amber-500 bg-amber-50/60"
                : review.acked
                  ? "border-teal-800/70"
                  : "border-amber-600"
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              {showLowConfidence && (
                <p className="text-sm font-semibold text-amber-700">
                  {t.lowConfidence}
                </p>
              )}
              {origin === "manual" && (
                <p className="rounded-full border-2 border-teal-700 px-3 py-0.5 text-sm font-semibold text-teal-800">
                  {t.manualOrigin}
                </p>
              )}
              {origin === "ai" && (
                <p className="rounded-full border-2 border-teal-700 px-3 py-0.5 text-sm font-semibold text-teal-800">
                  {t.aiOrigin}
                </p>
              )}
            </div>

            <div>
              <label className={labelCls} htmlFor={`${item.id}-nama`}>
                {t.medicine}
              </label>
              <input
                id={`${item.id}-nama`}
                className={inputCls}
                value={item.namaLabel}
                aria-invalid={namaMissing}
                aria-describedby={
                  namaMissing ? `${item.id}-nama-error` : undefined
                }
                onChange={(e) => updateItem(i, { namaLabel: e.target.value })}
              />
              {namaMissing && (
                <p
                  id={`${item.id}-nama-error`}
                  className="mt-1 text-base font-medium text-red-800"
                >
                  {t.fieldRequired}
                </p>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor={`${item.id}-warna`}>
                  {t.appearance}
                </label>
                <input
                  id={`${item.id}-warna`}
                  className={inputCls}
                  value={item.warnaBentuk ?? ""}
                  onChange={(e) =>
                    updateItem(i, { warnaBentuk: e.target.value })
                  }
                />
              </div>
              <div>
                <label className={labelCls} htmlFor={`${item.id}-dos`}>
                  {t.dose}
                </label>
                <input
                  id={`${item.id}-dos`}
                  className={inputCls}
                  value={item.dos}
                  aria-invalid={dosMissing}
                  aria-describedby={
                    dosMissing ? `${item.id}-dos-error` : undefined
                  }
                  onChange={(e) => updateItem(i, { dos: e.target.value })}
                />
                {dosMissing && (
                  <p
                    id={`${item.id}-dos-error`}
                    className="mt-1 text-base font-medium text-red-800"
                  >
                    {t.fieldRequired}
                  </p>
                )}
              </div>
              <div>
                <label className={labelCls} htmlFor={`${item.id}-kekerapan`}>
                  {t.freq}
                </label>
                <input
                  id={`${item.id}-kekerapan`}
                  className={inputCls}
                  value={item.kekerapan}
                  aria-invalid={kekerapanMissing}
                  aria-describedby={
                    kekerapanMissing ? `${item.id}-kekerapan-error` : undefined
                  }
                  onChange={(e) => updateItem(i, { kekerapan: e.target.value })}
                />
                {kekerapanMissing && (
                  <p
                    id={`${item.id}-kekerapan-error`}
                    className="mt-1 text-base font-medium text-red-800"
                  >
                    {t.fieldRequired}
                  </p>
                )}
              </div>
              <div>
                <label className={labelCls} htmlFor={`${item.id}-tempoh`}>
                  {t.duration}
                </label>
                <input
                  id={`${item.id}-tempoh`}
                  className={inputCls}
                  value={item.tempoh ?? ""}
                  onChange={(e) => updateItem(i, { tempoh: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className={labelCls} htmlFor={`${item.id}-arahan`}>
                {t.instructions}
              </label>
              <input
                id={`${item.id}-arahan`}
                className={inputCls}
                value={item.arahan ?? ""}
                onChange={(e) => updateItem(i, { arahan: e.target.value })}
              />
            </div>
            <div>
              <span className={labelCls}>{t.timing}</span>
              <div className="flex flex-wrap gap-2">
                {SLOT_KEYS.map((slot) => {
                  const selected = item.masaCadangan.includes(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleSlot(i, slot)}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 px-4 py-3 text-base font-medium transition-transform active:translate-x-[1px] active:translate-y-[1px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 ${
                        selected
                          ? "border-teal-800 bg-teal-800 text-white shadow-[2px_2px_0_0_rgba(19,78,74,0.4)]"
                          : "border-teal-800/70 bg-white text-teal-900"
                      }`}
                    >
                      {selected && (
                        <Check
                          className="h-4 w-4"
                          strokeWidth={3}
                          aria-hidden
                        />
                      )}
                      {t.slots[slot] ?? slot}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Per-medicine acknowledgement: keyed to content (lib/review.ts),
                so editing the name/dose/frequency above un-checks this. */}
            {onAckChange && (
              <div className="rounded-xl border-2 border-teal-900/20 bg-teal-50/50 p-3">
                <label className="flex cursor-pointer items-start gap-3 py-1">
                  <input
                    id={`${item.id}-ack`}
                    type="checkbox"
                    checked={review.acked}
                    disabled={review.missing.length > 0}
                    aria-describedby={`${item.id}-ack-status`}
                    onChange={(e) => onAckChange(key, e.target.checked)}
                    className="mt-1 h-7 w-7 shrink-0 accent-teal-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 disabled:opacity-40"
                  />
                  <span className="text-base font-semibold text-teal-900">
                    {t.ackLabel}
                  </span>
                </label>
                <p
                  id={`${item.id}-ack-status`}
                  className={`mt-1 flex items-center gap-2 text-base font-medium ${
                    review.acked
                      ? "text-teal-800"
                      : review.missing.length > 0
                        ? "text-red-800"
                        : "text-amber-800"
                  }`}
                  role="status"
                >
                  {review.acked ? (
                    <>
                      <Check
                        className="h-5 w-5"
                        strokeWidth={2.5}
                        aria-hidden
                      />
                      {t.sudahDisemak}
                    </>
                  ) : review.missing.length > 0 ? (
                    <>
                      <TriangleAlert
                        className="h-5 w-5"
                        strokeWidth={2.5}
                        aria-hidden
                      />
                      {t.fieldMissing} {missingText}
                    </>
                  ) : (
                    <>
                      <TriangleAlert
                        className="h-5 w-5"
                        strokeWidth={2.5}
                        aria-hidden
                      />
                      {t.belumDisemak}
                    </>
                  )}
                </p>
                {!review.acked && (
                  <p className="mt-1 text-sm text-gray-600">
                    {review.missing.length > 0
                      ? t.ackBlocked
                      : t.cannotConfirmHint}
                  </p>
                )}
              </div>
            )}

            {confirmRemoveId === item.id ? (
              <div
                role="group"
                aria-label={t.removeMedicineConfirm}
                className="rounded-xl border-2 border-red-800/70 bg-red-50 p-3"
              >
                <p className="text-base font-semibold text-red-900">
                  {t.removeMedicineConfirm}{" "}
                  {item.namaLabel.trim() || t.medicine}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      removeItem(i);
                      setConfirmRemoveId(null);
                      requestAnimationFrame(() =>
                        document.getElementById("tambah-ubat")?.focus(),
                      );
                    }}
                    className="min-h-[44px] rounded-lg border-2 border-red-800 bg-red-700 px-4 py-2 text-base font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
                  >
                    {t.yaBuang}
                  </button>
                  <button
                    type="button"
                    autoFocus
                    onClick={() => {
                      setConfirmRemoveId(null);
                      requestAnimationFrame(() =>
                        document.getElementById(`remove-${item.id}`)?.focus(),
                      );
                    }}
                    className="min-h-[44px] rounded-lg border-2 border-teal-800 bg-white px-4 py-2 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                  >
                    {t.batal}
                  </button>
                </div>
              </div>
            ) : (
              <button
                id={`remove-${item.id}`}
                type="button"
                aria-label={`${t.remove}: ${item.namaLabel.trim() || t.medicine}`}
                className="min-h-[44px] px-2 text-base font-medium text-red-700 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                onClick={() => setConfirmRemoveId(item.id)}
              >
                {t.remove}
              </button>
            )}
          </div>
        );
      })}

      <button
        id="tambah-ubat"
        type="button"
        className="w-full rounded-xl border-2 border-dashed border-teal-700 bg-white px-4 py-3 text-base font-medium text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        onClick={addItem}
      >
        {t.addUbat}
      </button>

      <div className="space-y-3 rounded-xl border-2 border-teal-800/70 bg-white p-4 shadow-[3px_3px_0_0_rgba(19,78,74,0.1)]">
        <div className="flex items-center justify-between">
          <h3 className="font-display flex items-center gap-2 text-lg font-bold text-teal-900">
            <Calendar
              className="h-5 w-5 text-teal-700"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.temujanjiTitle}
          </h3>
          {extraction.temujanji && (
            <button
              id="buang-temujanji"
              type="button"
              className="min-h-[44px] px-2 text-base font-medium text-red-700 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
              onClick={() => setConfirmAppt(true)}
            >
              {t.buangTemujanji}
            </button>
          )}
        </div>
        {confirmAppt && extraction.temujanji && (
          <div
            role="group"
            aria-label={t.removeAppointmentConfirm}
            className="rounded-xl border-2 border-red-800/70 bg-red-50 p-3"
          >
            <p className="text-base font-semibold text-red-900">
              {t.removeAppointmentConfirm} {extraction.temujanji.tarikh}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={clearTemujanji}
                className="min-h-[44px] rounded-lg border-2 border-red-800 bg-red-700 px-4 py-2 text-base font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
              >
                {t.yaBuang}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  setConfirmAppt(false);
                  requestAnimationFrame(() =>
                    document.getElementById("buang-temujanji")?.focus(),
                  );
                }}
                className="min-h-[44px] rounded-lg border-2 border-teal-800 bg-white px-4 py-2 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.batal}
              </button>
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="temujanji-tarikh">
              {t.date}
            </label>
            <input
              id="temujanji-tarikh"
              type="date"
              className={inputCls}
              value={extraction.temujanji?.tarikh ?? ""}
              aria-invalid={dateMissing}
              aria-describedby={
                dateMissing ? "temujanji-tarikh-error" : undefined
              }
              onChange={(e) => updateTemujanji({ tarikh: e.target.value })}
            />
            {dateMissing && (
              <p
                id="temujanji-tarikh-error"
                className="mt-1 text-base font-medium text-red-800"
              >
                {t.tarikhDiperlukan}
              </p>
            )}
          </div>
          <div>
            <label className={labelCls} htmlFor="temujanji-masa">
              {t.time}
            </label>
            <input
              id="temujanji-masa"
              type="time"
              className={inputCls}
              value={extraction.temujanji?.masa ?? ""}
              onChange={(e) => updateTemujanji({ masa: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="temujanji-klinik">
              {t.clinic}
            </label>
            <input
              id="temujanji-klinik"
              className={inputCls}
              value={extraction.temujanji?.klinik ?? ""}
              onChange={(e) => updateTemujanji({ klinik: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="temujanji-doktor">
              {t.doctor}
            </label>
            <input
              id="temujanji-doktor"
              className={inputCls}
              value={extraction.temujanji?.doktor ?? ""}
              onChange={(e) => updateTemujanji({ doktor: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="temujanji-nota">
              {t.notes}
            </label>
            {/* Potentially instruction-bearing text must not bypass review. */}
            <input
              id="temujanji-nota"
              className={inputCls}
              value={extraction.temujanji?.nota ?? ""}
              onChange={(e) => updateTemujanji({ nota: e.target.value })}
            />
          </div>
        </div>
      </div>
    </fieldset>
  );
}

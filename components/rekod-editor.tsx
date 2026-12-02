"use client";

// UbatKu — shared record editor: editable medicine items + appointment section.
// Used by the scan flow (before first save) and the sunting flow (editing a saved
// record). Human-in-the-loop is mandatory (FR-03/04): every field is editable.
import type { ExtractionResult, Temujanji, UbatItem } from "@/shared/types";
import { newId } from "@/lib/id";
import { useLang } from "./lang-provider";

const SLOT_KEYS = ["pagi", "tengah hari", "petang", "malam"] as const;

export function RekodEditor({
  extraction,
  onChange,
}: {
  extraction: ExtractionResult;
  onChange: (next: ExtractionResult) => void;
}) {
  const { t } = useLang();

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
    onChange({ ...extraction, items: extraction.items.filter((_, i) => i !== index) });
  };

  const addItem = () => {
    onChange({
      ...extraction,
      items: [
        ...extraction.items,
        {
          id: newId(),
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
    const base: Temujanji =
      extraction.temujanji ?? { tarikh: "", masa: null, klinik: null, doktor: null, nota: null };
    onChange({ ...extraction, temujanji: { ...base, ...patch } });
  };

  const clearTemujanji = () => {
    onChange({ ...extraction, temujanji: null });
  };

  const inputCls =
    "w-full rounded-lg border border-teal-200 bg-white px-3 py-2 text-base text-gray-900 focus:border-teal-500 focus:outline-none";
  const labelCls = "mb-1 block text-sm font-medium text-teal-900";

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-bold text-teal-900">{t.reviewTitle}</h2>
      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t.mustReview}</p>

      {extraction.amaranKabur.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {extraction.amaranKabur.map((a, i) => (
            <li key={i}>⚠ {a}</li>
          ))}
        </ul>
      )}

      {extraction.items.map((item, i) => (
        <div
          key={item.id}
          className={`space-y-3 rounded-xl border bg-white p-4 ${
            item.confidence === "low" ? "border-amber-400" : "border-teal-200"
          }`}
        >
          {item.confidence === "low" && (
            <p className="text-sm font-semibold text-amber-700">{t.lowConfidence}</p>
          )}
          <div>
            <label className={labelCls}>{t.medicine}</label>
            <input
              className={inputCls}
              value={item.namaLabel}
              onChange={(e) => updateItem(i, { namaLabel: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{t.appearance}</label>
              <input
                className={inputCls}
                value={item.warnaBentuk ?? ""}
                onChange={(e) => updateItem(i, { warnaBentuk: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>{t.dose}</label>
              <input
                className={inputCls}
                value={item.dos}
                onChange={(e) => updateItem(i, { dos: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>{t.freq}</label>
              <input
                className={inputCls}
                value={item.kekerapan}
                onChange={(e) => updateItem(i, { kekerapan: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>{t.duration}</label>
              <input
                className={inputCls}
                value={item.tempoh ?? ""}
                onChange={(e) => updateItem(i, { tempoh: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>{t.instructions}</label>
            <input
              className={inputCls}
              value={item.arahan ?? ""}
              onChange={(e) => updateItem(i, { arahan: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>{t.timing}</label>
            <div className="flex flex-wrap gap-2">
              {SLOT_KEYS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => toggleSlot(i, slot)}
                  className={`rounded-full px-4 py-2 text-sm font-medium ${
                    item.masaCadangan.includes(slot)
                      ? "bg-teal-600 text-white"
                      : "border border-teal-300 bg-white text-teal-800"
                  }`}
                >
                  {t.slots[slot] ?? slot}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="text-sm font-medium text-red-700"
            onClick={() => removeItem(i)}
          >
            {t.remove}
          </button>
        </div>
      ))}

      <button
        type="button"
        className="w-full rounded-xl border-2 border-dashed border-teal-400 bg-white px-4 py-3 text-sm font-medium text-teal-800"
        onClick={addItem}
      >
        {t.addUbat}
      </button>

      <div className="space-y-3 rounded-xl border border-teal-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-teal-900">📅 {t.temujanjiTitle}</h3>
          {extraction.temujanji && (
            <button
              type="button"
              className="text-sm font-medium text-red-700"
              onClick={clearTemujanji}
            >
              {t.buangTemujanji}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>{t.date}</label>
            <input
              type="date"
              className={inputCls}
              value={extraction.temujanji?.tarikh ?? ""}
              onChange={(e) => updateTemujanji({ tarikh: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>{t.time}</label>
            <input
              type="time"
              className={inputCls}
              value={extraction.temujanji?.masa ?? ""}
              onChange={(e) => updateTemujanji({ masa: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>{t.clinic}</label>
            <input
              className={inputCls}
              value={extraction.temujanji?.klinik ?? ""}
              onChange={(e) => updateTemujanji({ klinik: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>{t.doctor}</label>
            <input
              className={inputCls}
              value={extraction.temujanji?.doktor ?? ""}
              onChange={(e) => updateTemujanji({ doktor: e.target.value })}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

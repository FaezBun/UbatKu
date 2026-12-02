"use client";

// UbatKu — quick appointment form (add/edit/remove) with optional card scanning:
// camera → /api/extract → auto-fill for review. Saves via PATCH (no LLM cost
// unless the card scan is used).
import { useRef, useState } from "react";
import { Calendar, Camera, X } from "lucide-react";
import { fileToCompressedBase64 } from "@/lib/image";
import { inputCls, labelCls } from "@/lib/ui";
import { useLang } from "./lang-provider";
import type { Rekod, Temujanji } from "@/shared/types";

export function TemujanjiForm({
  rekod,
  onDone,
}: {
  rekod: Rekod;
  onDone: () => void; // parent refetches the record after save/remove
}) {
  const { lang, t } = useLang();
  const fileRef = useRef<HTMLInputElement>(null);
  const existing = rekod.extraction.temujanji;

  const [tarikh, setTarikh] = useState(existing?.tarikh ?? "");
  const [masa, setMasa] = useState(existing?.masa ?? "");
  const [klinik, setKlinik] = useState(existing?.klinik ?? "");
  const [doktor, setDoktor] = useState(existing?.doktor ?? "");
  const [nota, setNota] = useState(existing?.nota ?? "");
  const [busy, setBusy] = useState<"scan" | "save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scanCard = async (file: File | undefined) => {
    if (!file) return;
    setBusy("scan");
    setError(null);
    try {
      const image = await fileToCompressedBase64(file);
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          imageBase64: image.imageBase64,
          mimeType: image.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? t.failed);
        return;
      }
      const found: Temujanji | null = data?.temujanji ?? null;
      if (!found || !found.tarikh) {
        setError(t.kadTakJumpa);
        return;
      }
      setTarikh(found.tarikh);
      setMasa(found.masa ?? "");
      setKlinik(found.klinik ?? "");
      setDoktor(found.doktor ?? "");
      // note: keep user's existing note
    } catch {
      setError(t.failed);
    } finally {
      setBusy(null);
    }
  };

  const patch = async (temujanji: Temujanji | null) => {
    const res = await fetch(`/api/rekod/${rekod.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        extraction: { ...rekod.extraction, temujanji },
        jadual: rekod.jadual,
      }),
    });
    if (!res.ok) throw new Error("save failed");
  };

  const save = async () => {
    if (!tarikh) {
      setError(lang === "bm" ? "Tarikh diperlukan." : "Date is required.");
      return;
    }
    setBusy("save");
    setError(null);
    try {
      await patch({
        tarikh,
        masa: masa || null,
        klinik: klinik || null,
        doktor: doktor || null,
        nota: nota || null,
      });
      onDone();
    } catch {
      setError(t.failed);
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("remove");
    setError(null);
    try {
      await patch(null);
      onDone();
    } catch {
      setError(t.failed);
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold text-teal-900">
            <Calendar
              className="h-6 w-6 text-teal-700"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.temujanjiTitle}
          </h2>
          <button
            type="button"
            onClick={onDone}
            className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-teal-800/60 bg-white text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            aria-label="Close"
          >
            <X className="h-5 w-5" strokeWidth={2.5} aria-hidden />
          </button>
        </div>

        {error && (
          <p className="mt-3 rounded-lg border-2 border-red-400 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={busy !== null}
          onClick={() => fileRef.current?.click()}
          className="mt-4 flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-teal-400 bg-white px-4 py-5 text-center hover:bg-teal-100/50 disabled:opacity-40"
        >
          <span className="text-2xl text-teal-700">
            <Camera className="h-8 w-8" strokeWidth={2.5} aria-hidden />
          </span>
          <span className="text-sm font-semibold text-teal-900">
            {busy === "scan" ? t.reading : t.imbasKad}
          </span>
          <span className="text-sm text-gray-500">{t.imbasKadHint}</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={(e) => scanCard(e.target.files?.[0])}
        />

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>{t.date}</label>
            <input
              type="date"
              className={inputCls}
              value={tarikh}
              onChange={(e) => setTarikh(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>{t.time}</label>
            <input
              type="time"
              className={inputCls}
              value={masa}
              onChange={(e) => setMasa(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>{t.clinic}</label>
            <input
              className={inputCls}
              value={klinik}
              onChange={(e) => setKlinik(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>{t.doctor}</label>
            <input
              className={inputCls}
              value={doktor}
              onChange={(e) => setDoktor(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label className={labelCls}>{t.notes}</label>
            <input
              className={inputCls}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy !== null}
            onClick={save}
            className="flex-1 rounded-xl bg-teal-600 px-5 py-3 text-base font-semibold text-white hover:bg-teal-700 disabled:opacity-40"
          >
            {busy === "save" ? "…" : t.simpanTemujanji}
          </button>
          {existing && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={remove}
              className="rounded-xl border border-red-300 bg-white px-5 py-3 text-base font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"
            >
              {busy === "remove" ? "…" : t.buangTemujanji}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

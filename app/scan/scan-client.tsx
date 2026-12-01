"use client";

// UbatKu — scan: pick photo → /api/extract → review & confirm → /api/analyze → save.
// Simple version: plain inputs, no fancy components. Human-in-the-loop is mandatory (FR-03/04).
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { NavBar } from "@/components/nav-bar";
import type { ExtractionResult, Temujanji, UbatItem } from "@/shared/types";

const SLOT_KEYS = ["pagi", "tengah hari", "petang", "malam"] as const;

type ImageData = { imageBase64: string; mimeType: "image/jpeg" | "image/png" | "image/webp"; preview: string };

async function fileToCompressedBase64(file: File): Promise<ImageData> {
  try {
    const bitmap = await createImageBitmap(file);
    const max = 1600;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(bitmap, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    return {
      imageBase64: dataUrl.split(",")[1] ?? "",
      mimeType: "image/jpeg",
      preview: dataUrl,
    };
  } catch {
    // Fallback: no compression.
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    return {
      imageBase64: dataUrl.split(",")[1] ?? "",
      mimeType: (file.type === "image/png" || file.type === "image/webp"
        ? file.type
        : "image/jpeg") as ImageData["mimeType"],
      preview: dataUrl,
    };
  }
}

export function ScanClient({ userName }: { userName: string | null }) {
  const router = useRouter();
  const { lang, t } = useLang();
  const fileRef = useRef<HTMLInputElement>(null);

  const [nama, setNama] = useState("");
  const [image, setImage] = useState<ImageData | null>(null);
  const [stage, setStage] = useState<"pick" | "reading" | "review" | "saving">("pick");
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const data = await fileToCompressedBase64(file);
      if (data.imageBase64.length > 6_900_000) {
        setError(lang === "bm" ? "Fail terlalu besar (maks ~5MB)." : "File too large (max ~5MB).");
        return;
      }
      setImage(data);
      setStage("pick");
    } catch {
      setError(t.failed);
    }
  };

  const readLabel = async () => {
    if (!image) return;
    setStage("reading");
    setError(null);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ imageBase64: image.imageBase64, mimeType: image.mimeType }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? t.failed);
        setStage("pick");
        return;
      }
      setExtraction(data as ExtractionResult);
      setStage("review");
    } catch {
      setError(t.failed);
      setStage("pick");
    }
  };

  const updateItem = (index: number, patch: Partial<UbatItem>) => {
    setExtraction((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((item, i) => (i === index ? { ...item, ...patch } : item));
      return { ...prev, items };
    });
  };

  const toggleSlot = (index: number, slot: string) => {
    setExtraction((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((item, i) => {
        if (i !== index) return item;
        const has = item.masaCadangan.includes(slot);
        const masaCadangan = has
          ? item.masaCadangan.filter((s) => s !== slot)
          : [...item.masaCadangan, slot];
        return { ...item, masaCadangan };
      });
      return { ...prev, items };
    });
  };

  const updateTemujanji = (patch: Partial<Temujanji>) => {
    setExtraction((prev) => {
      if (!prev) return prev;
      const base = prev.temujanji ?? { tarikh: "", masa: null, klinik: null, doktor: null, nota: null };
      return { ...prev, temujanji: { ...base, ...patch } };
    });
  };

  const confirmAndGenerate = async () => {
    if (!extraction || !nama.trim()) {
      setError(lang === "bm" ? "Isi nama pesakit dahulu." : "Fill in the patient name first.");
      return;
    }
    setStage("saving");
    setError(null);
    try {
      // 1. Generate the schedule from the confirmed extraction.
      const analyzeRes = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ extraction, lang }),
      });
      const analyzeData = await analyzeRes.json();
      if (!analyzeRes.ok) {
        setError(analyzeData?.error?.message ?? t.failed);
        setStage("review");
        return;
      }

      // 2. Create the record, then persist extraction + jadual.
      const createRes = await fetch("/api/rekod", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nama: nama.trim(), lang }),
      });
      const created = await createRes.json();
      if (!createRes.ok) throw new Error(created?.error?.message ?? "create failed");

      const saved = await fetch(`/api/rekod/${created.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          extraction: analyzeData.extraction ?? extraction,
          jadual: analyzeData,
        }),
      });
      if (!saved.ok) throw new Error("save failed");

      router.push(`/jadual/${created.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
      setStage("review");
    }
  };

  const inputCls =
    "w-full rounded-lg border border-teal-200 bg-white px-3 py-2 text-base text-gray-900 focus:border-teal-500 focus:outline-none";
  const labelCls = "mb-1 block text-sm font-medium text-teal-900";

  return (
    <div className="flex min-h-screen flex-col bg-teal-50 pb-20">
      <header className="flex items-center justify-between border-b border-teal-200 bg-white px-5 py-3">
        <button type="button" onClick={() => router.push("/")} className="text-sm font-semibold text-teal-800">
          ← {t.back}
        </button>
        <div className="flex items-center gap-3">
          {userName && <span className="hidden text-sm text-gray-600 sm:inline">{userName}</span>}
          <button type="button" onClick={() => signOut({ callbackUrl: "/" })} className="text-sm font-medium text-red-700">
            {t.logout}
          </button>
          <LangToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-5 py-6">
        <h1 className="text-xl font-bold text-teal-900">📷 {t.scanCta}</h1>

        {error && (
          <p className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>
        )}

        {stage === "pick" || stage === "reading" ? (
          <div className="mt-6 space-y-5">
            <div>
              <label className={labelCls} htmlFor="nama">
                {t.patientName}
              </label>
              <input
                id="nama"
                className={inputCls}
                placeholder={t.namaPlaceholder}
                value={nama}
                onChange={(e) => setNama(e.target.value)}
              />
            </div>

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-teal-400 bg-white px-4 py-8 text-center hover:bg-teal-50"
            >
              {image ? (
                <img src={image.preview} alt="preview" className="max-h-48 rounded-lg" />
              ) : (
                <span className="text-3xl">🖼️</span>
              )}
              <span className="text-base font-medium text-teal-900">
                {image ? (lang === "bm" ? "Tukar gambar" : "Change photo") : t.pickImage}
              </span>
              <span className="text-xs text-gray-500">{t.imageHint}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />

            <button
              type="button"
              disabled={!image || stage === "reading"}
              onClick={readLabel}
              className="w-full rounded-xl bg-teal-600 px-6 py-4 text-lg font-semibold text-white hover:bg-teal-700 disabled:opacity-40"
            >
              {stage === "reading" ? t.reading : t.readLabel}
            </button>
          </div>
        ) : (
          extraction && (
            <div className="mt-6 space-y-6">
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
                    onClick={() =>
                      setExtraction((prev) =>
                        prev ? { ...prev, items: prev.items.filter((_, j) => j !== i) } : prev,
                      )
                    }
                  >
                    {t.remove}
                  </button>
                </div>
              ))}

              <button
                type="button"
                className="w-full rounded-xl border-2 border-dashed border-teal-400 bg-white px-4 py-3 text-sm font-medium text-teal-800"
                onClick={() =>
                  setExtraction((prev) =>
                    prev
                      ? {
                          ...prev,
                          items: [
                            ...prev.items,
                            {
                              id: crypto.randomUUID(),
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
                        }
                      : prev,
                  )
                }
              >
                {t.addUbat}
              </button>

              <div className="space-y-3 rounded-xl border border-teal-200 bg-white p-4">
                <h3 className="text-base font-bold text-teal-900">📅 {t.temujanjiTitle}</h3>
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

              <button
                type="button"
                disabled={stage === "saving"}
                onClick={confirmAndGenerate}
                className="w-full rounded-xl bg-teal-600 px-6 py-4 text-lg font-semibold text-white hover:bg-teal-700 disabled:opacity-40"
              >
                {stage === "saving" ? t.generating : t.confirm}
              </button>
            </div>
          )
        )}
      </main>

      <NavBar />
    </div>
  );
}

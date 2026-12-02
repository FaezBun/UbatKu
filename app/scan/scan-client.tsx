"use client";

// UbatKu — scan: pick photo (camera on phones) → /api/extract → review & confirm
// (shared RekodEditor) → /api/analyze → save record.
// Extras: patient dropdown (existing names + free text), an explicit appointment
// scan button, and a draft that survives navigating away and back.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { NavBar } from "@/components/nav-bar";
import { RekodEditor } from "@/components/rekod-editor";
import { fileToCompressedBase64, type ImageData } from "@/lib/image";
import { hintCls, inputCls, labelCls } from "@/lib/ui";
import type { ExtractionResult, Rekod } from "@/shared/types";

const DRAFT_KEY = "ubatku:scan-draft";

export function ScanClient({ userName }: { userName: string | null }) {
  const router = useRouter();
  const { lang, t } = useLang();
  const fileRef = useRef<HTMLInputElement>(null);

  const [nama, setNama] = useState("");
  const [pesakitNames, setPesakitNames] = useState<string[]>([]);
  const [image, setImage] = useState<ImageData | null>(null);
  const [stage, setStage] = useState<"pick" | "reading" | "review" | "saving">(
    "pick",
  );
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);

  // Restore draft + load existing patient names (once).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as {
          stage?: string;
          nama?: string;
          extraction?: ExtractionResult;
        };
        if (draft.nama) setNama(draft.nama);
        if (draft.stage === "review" && draft.extraction) {
          setExtraction(draft.extraction);
          setStage("review");
          setRestored(true);
        }
      }
    } catch {
      // ignore corrupt drafts
    }
    fetch("/api/rekod")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        const names = Array.isArray(data)
          ? [...new Set(data.map((r: Rekod) => r.nama))]
          : [];
        setPesakitNames(names);
      })
      .catch(() => {});
  }, []);

  // Persist the draft whenever it changes (photo excluded — re-pick if needed).
  useEffect(() => {
    try {
      if (stage === "review" && extraction) {
        window.localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({ stage: "review", nama, extraction }),
        );
      } else if (stage === "pick" && nama) {
        window.localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({ stage: "pick", nama }),
        );
      }
    } catch {
      // storage full/unavailable — drafts are best-effort
    }
  }, [stage, nama, extraction]);

  const resetDraft = () => {
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {}
    setNama("");
    setImage(null);
    setExtraction(null);
    setStage("pick");
    setError(null);
    setRestored(false);
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const data = await fileToCompressedBase64(file);
      if (data.imageBase64.length > 6_900_000) {
        setError(
          lang === "bm"
            ? "Fail terlalu besar (maks ~5MB)."
            : "File too large (max ~5MB).",
        );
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
        body: JSON.stringify({
          imageBase64: image.imageBase64,
          mimeType: image.mimeType,
        }),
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

  const confirmAndGenerate = async () => {
    if (!extraction || !nama.trim()) {
      setError(
        lang === "bm"
          ? "Isi nama pesakit dahulu."
          : "Fill in the patient name first.",
      );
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
      if (!createRes.ok)
        throw new Error(created?.error?.message ?? "create failed");

      const saved = await fetch(`/api/rekod/${created.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          extraction: analyzeData.extraction ?? extraction,
          jadual: analyzeData,
        }),
      });
      if (!saved.ok) throw new Error("save failed");

      // Success — clear the draft.
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {}
      router.push(`/jadual/${created.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
      setStage("review");
    }
  };

  const pesakitInput = (id: string) => (
    <div>
      <label className={labelCls} htmlFor={id}>
        {t.patientName}
      </label>
      <input
        id={id}
        className={inputCls}
        list="senarai-pesakit"
        placeholder={t.namaPlaceholder}
        value={nama}
        onChange={(e) => setNama(e.target.value)}
      />
      <datalist id="senarai-pesakit">
        {pesakitNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <p className={hintCls}>{t.pesakitAda}</p>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-teal-50 pb-20">
      <header className="flex items-center justify-between border-b border-teal-200 bg-white px-5 py-3">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="text-sm font-semibold text-teal-800"
        >
          ← {t.back}
        </button>
        <div className="flex items-center gap-3">
          {userName && (
            <span className="hidden text-sm text-gray-600 sm:inline">
              {userName}
            </span>
          )}
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/" })}
            className="text-sm font-medium text-red-700"
          >
            {t.logout}
          </button>
          <LangToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-5 py-6">
        <h1 className="font-display text-2xl font-bold text-teal-900">
          📷 {t.scanCta}
        </h1>

        {restored && stage === "review" && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-teal-300 bg-teal-100 p-3">
            <p className="text-sm text-teal-900">
              {lang === "bm"
                ? "Draf anda dipulihkan — data anda selamat."
                : "Your draft was restored — your data is safe."}
            </p>
            <button
              type="button"
              onClick={resetDraft}
              className="text-sm font-semibold text-teal-800 underline"
            >
              {t.buangDraf}
            </button>
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}

        {stage === "pick" || stage === "reading" ? (
          <div className="mt-6 space-y-5">
            {pesakitInput("nama")}

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-teal-400 bg-white px-4 py-8 text-center hover:bg-teal-50"
            >
              {image ? (
                <img
                  src={image.preview}
                  alt="preview"
                  className="max-h-48 rounded-lg"
                />
              ) : (
                <span className="text-3xl">🖼️</span>
              )}
              <span className="text-base font-medium text-teal-900">
                {image
                  ? lang === "bm"
                    ? "Tukar gambar"
                    : "Change photo"
                  : t.pickImage}
              </span>
              <span className="text-xs text-gray-500">{t.imageHint}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />

            <button
              type="button"
              disabled={!image || stage === "reading"}
              onClick={readLabel}
              className="w-full rounded-xl bg-teal-600 px-6 py-4 text-lg font-semibold text-white hover:bg-teal-700 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              {stage === "reading" ? t.reading : t.readLabel}
            </button>

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full rounded-xl border-2 border-amber-400 bg-amber-50 px-6 py-3 text-base font-semibold text-amber-800 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
            >
              {t.scanTemujanji}
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  setExtraction({
                    items: [],
                    temujanji: null,
                    amaranKabur: [],
                    perluSemak: false,
                  });
                  setStage("review");
                  setError(null);
                }}
                className="w-full rounded-xl border-2 border-teal-400 bg-white px-6 py-3 text-base font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.isiManual}
              </button>
              <p className="mt-2 text-sm text-gray-500">{t.manualHint}</p>
            </div>
          </div>
        ) : (
          extraction && (
            <div className="mt-6 space-y-6">
              {pesakitInput("nama2")}

              <RekodEditor extraction={extraction} onChange={setExtraction} />

              <button
                type="button"
                disabled={stage === "saving"}
                onClick={confirmAndGenerate}
                className="w-full rounded-xl bg-teal-600 px-6 py-4 text-lg font-semibold text-white hover:bg-teal-700 disabled:opacity-40"
              >
                {stage === "saving" ? t.generating : t.confirm}
              </button>

              <button
                type="button"
                onClick={resetDraft}
                className="w-full text-sm font-medium text-gray-500 underline"
              >
                {t.buangDraf}
              </button>
            </div>
          )
        )}
      </main>

      <NavBar />
    </div>
  );
}

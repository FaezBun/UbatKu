"use client";

// UbatKu — scan: pick photo (camera on phones) → /api/extract → review & confirm
// (shared RekodEditor) → /api/analyze → save record.
// Extras: patient dropdown (existing names + free text), an explicit appointment
// scan button, and a draft that survives navigating away and back.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { Calendar, Camera, ImagePlus, Pencil } from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { RekodEditor } from "@/components/rekod-editor";
import { StepProgress } from "@/components/stepper";
import { fileToCompressedBase64, type ImageData } from "@/lib/image";
import { hintCls, inputCls, labelCls } from "@/lib/ui";
import type { ExtractionResult, Rekod } from "@/shared/types";

const DRAFT_KEY = "ubatku:scan-draft";
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const READ_TIMEOUT_MS = 90_000;

export function ScanClient({ userName }: { userName: string | null }) {
  const router = useRouter();
  const { lang, t } = useLang();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  // Ref guards: synchronous double-submit protection (button disabled is UI
  // only — Enter key / rapid taps can still re-enter the handler).
  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const [nama, setNama] = useState("");
  const [pesakitNames, setPesakitNames] = useState<string[]>([]);
  const [image, setImage] = useState<ImageData | null>(null);
  const [stage, setStage] = useState<"pick" | "reading" | "review" | "saving">(
    "pick",
  );
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [namaPrefilled, setNamaPrefilled] = useState(false);

  // Elapsed-seconds counter during extraction — honest feedback instead of a
  // fabricated progress percentage (NN/g: show real work / elapsed time).
  useEffect(() => {
    if (stage !== "reading") return;
    setElapsed(0);
    const id = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [stage]);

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
    setNamaPrefilled(false);
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    // accept is a hint only — validate type + size before any request.
    // Empty type allowed through: iOS library files sometimes report "" and
    // the canvas decode in fileToCompressedBase64 decides if it is readable.
    if (
      file.size === 0 ||
      (!ALLOWED_TYPES.has(file.type) && file.type !== "")
    ) {
      setError(t.gambarTidakSah);
      return;
    }
    try {
      const data = await fileToCompressedBase64(file);
      if (data.imageBase64.length > 6_900_000) {
        setError(t.failTerlaluBesar);
        return;
      }
      setImage(data);
      setStage("pick");
    } catch {
      setError(t.gambarTidakSah);
    }
  };

  // Reset the input after handling so selecting the SAME file again still
  // fires onChange (browsers skip duplicate selections otherwise).
  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    await pickFile(file);
  };

  const readLabel = async () => {
    if (!image || inFlightRef.current) return;
    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setStage("reading");
    setError(null);
    try {
      // User-cancel + 90s timeout combined (AbortSignal.any when available).
      const anySig = (
        AbortSignal as { any?: (signals: AbortSignal[]) => AbortSignal }
      ).any;
      const signal = anySig
        ? anySig([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)])
        : controller.signal;
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          imageBase64: image.imageBase64,
          mimeType: image.mimeType,
        }),
        signal,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? t.failed);
        setStage("pick");
        return;
      }
      const result = data as ExtractionResult;
      setExtraction(result);
      // Prefill the patient name from the card/label when the user has not
      // typed one (transient field — the user reviews and can correct it).
      if (!nama.trim() && result.temujanji?.namaPesakit) {
        setNama(result.temujanji.namaPesakit);
        setNamaPrefilled(true);
      }
      setStage("review");
    } catch (e) {
      // Distinguish user cancel / timeout / network so the message tells the
      // user what to DO, not what failed (no codes, no jargon).
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") setError(t.dibatalkan);
      else if (name === "TimeoutError") setError(t.terlaluLama);
      else setError(t.masalahRangkaian);
      setStage("pick");
    } finally {
      inFlightRef.current = false;
      abortRef.current = null;
    }
  };

  const cancelReading = () => abortRef.current?.abort();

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
      {namaPrefilled && (
        <p className="mt-1 text-sm font-medium text-amber-800">
          <Pencil
            className="mr-1 inline h-4 w-4"
            strokeWidth={2.5}
            aria-hidden
          />{" "}
          {t.namaDariKad}
        </p>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col pb-20">
      <header className="flex items-center justify-between border-b-2 border-teal-900/15 bg-white/80 backdrop-blur px-5 py-3">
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
        <h1 className="font-display flex items-center gap-3 text-2xl font-bold text-teal-900">
          <Camera
            className="h-8 w-8 text-teal-700"
            strokeWidth={2.5}
            aria-hidden
          />{" "}
          {t.scanCta}
        </h1>

        <StepProgress
          current={stage === "pick" || stage === "reading" ? 1 : 2}
        />

        {restored && stage === "review" && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border-2 border-teal-800/60 bg-teal-100 p-3">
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
          <p className="mt-4 rounded-lg border-2 border-red-400 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}

        {stage === "pick" || stage === "reading" ? (
          <div className="mt-6 space-y-5">
            {pesakitInput("nama")}

            {image ? (
              <div className="rounded-2xl border-2 border-teal-900/80 bg-white p-3 shadow-[4px_4px_0_0_rgba(19,78,74,0.12)]">
                <img
                  src={image.preview}
                  alt={t.altPreview}
                  className="mx-auto max-h-48 rounded-lg"
                />
                <p className="mt-2 text-center text-base text-teal-900">
                  {t.gambarSedia}
                </p>
              </div>
            ) : (
              <p className={hintCls}>{t.pickImage}</p>
            )}

            {/* Camera and gallery are separate actions: on Android 14+ a
                capture-only input opens the camera without a library option,
                and a plain input opens the photo picker without a camera —
                only two inputs cover both (and desktop ignores capture). */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={stage === "reading"}
                onClick={() => cameraRef.current?.click()}
                className="w-full rounded-xl border-2 border-teal-800 bg-teal-600 px-6 py-4 text-lg font-semibold text-white shadow-[3px_3px_0_0_rgba(19,78,74,0.4)] transition-transform hover:bg-teal-700 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                <Camera
                  className="inline h-6 w-6"
                  strokeWidth={2.5}
                  aria-hidden
                />{" "}
                {t.ambilGambar}
              </button>
              <button
                type="button"
                disabled={stage === "reading"}
                onClick={() => galleryRef.current?.click()}
                className="w-full rounded-xl border-2 border-dashed border-teal-700 bg-white px-6 py-4 text-lg font-semibold text-teal-900 hover:bg-teal-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                <ImagePlus
                  className="inline h-6 w-6"
                  strokeWidth={2.5}
                  aria-hidden
                />{" "}
                {t.pilihGambar}
              </button>
            </div>
            <input
              ref={cameraRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="hidden"
              onChange={onFileChange}
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={onFileChange}
            />
            <p className={hintCls}>{t.imageHint}</p>

            {stage === "reading" ? (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border-2 border-teal-900/80 bg-white p-4 shadow-[4px_4px_0_0_rgba(19,78,74,0.12)]"
              >
                <p className="text-lg font-semibold text-teal-900">
                  {t.membacaLabel}{" "}
                  <span className="tabular-nums text-gray-600">
                    ({elapsed}s)
                  </span>
                </p>
                {elapsed > 15 && (
                  <p className="mt-1 text-base text-gray-600">
                    {t.masihMembaca}
                  </p>
                )}
                <button
                  type="button"
                  onClick={cancelReading}
                  className="mt-3 w-full rounded-xl border-2 border-amber-400 bg-amber-50 px-6 py-3 text-lg font-semibold text-amber-800 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
                >
                  {t.batalkan}
                </button>
              </div>
            ) : (
              image && (
                <button
                  type="button"
                  onClick={readLabel}
                  className="w-full rounded-xl border-2 border-teal-800 bg-teal-600 px-6 py-4 text-lg font-semibold text-white shadow-[3px_3px_0_0_rgba(19,78,74,0.4)] transition-transform hover:bg-teal-700 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  {error ? t.cubaSemula : t.readLabel}
                </button>
              )
            )}

            <button
              type="button"
              disabled={stage === "reading"}
              onClick={() => galleryRef.current?.click()}
              className="w-full rounded-xl border-2 border-amber-600 bg-amber-50 px-6 py-3 text-base font-semibold text-amber-900 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
            >
              <Calendar
                className="inline h-5 w-5"
                strokeWidth={2.5}
                aria-hidden
              />{" "}
              {t.scanTemujanji}
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                disabled={stage === "reading"}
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
                className="w-full rounded-xl border-2 border-teal-800 bg-white px-6 py-3 text-base font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.2)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                <Pencil
                  className="inline h-5 w-5"
                  strokeWidth={2.5}
                  aria-hidden
                />{" "}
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
    </div>
  );
}

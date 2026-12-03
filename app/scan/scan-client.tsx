"use client";

// UbatKu — scan: pick photo (website file picker) → /api/extract → review & confirm
// (shared RekodEditor + FE-03 gate) → /api/analyze → save record.
// FE-03: the original photo stays beside the fields during review (zoomable
// via PhotoViewer), each medicine needs a content-keyed acknowledgement
// before generating, and the draft is session-only and per-account (never
// another user's medication details, never persisted beyond the tab).
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { Camera, ImagePlus, Pencil, X, ZoomIn } from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { DocumentsIllustration } from "@/components/documents-illustration";
import { IndeterminateProgress } from "@/components/indeterminate-progress";
import { PatientPicker } from "@/components/patient-picker";
import { PhotoViewer } from "@/components/photo-viewer";
import { RekodEditor } from "@/components/rekod-editor";
import { StepProgress } from "@/components/stepper";
import { fileToCompressedBase64, type ImageData } from "@/lib/image";
import { apiErrorText } from "@/lib/i18n";
import { reviewStatus } from "@/lib/review";
import { hintCls, labelCls } from "@/lib/ui";
import type { ExtractionResult, Rekod } from "@/shared/types";

const LEGACY_DRAFT_KEY = "ubatku:scan-draft"; // pre-FE-03 localStorage draft
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const READ_TIMEOUT_MS = 90_000;

// Session-stored drafts are untrusted input (OWASP): check the shape before
// rendering, and drop anything malformed instead of crashing the review.
function looksLikeExtraction(v: unknown): v is ExtractionResult {
  if (typeof v !== "object" || v === null) return false;
  const e = v as Record<string, unknown>;
  if (!Array.isArray(e.items)) return false;
  return e.items.every(
    (it) =>
      typeof it === "object" &&
      it !== null &&
      ["id", "namaLabel", "dos", "kekerapan"].every(
        (f) => typeof (it as Record<string, unknown>)[f] === "string",
      ),
  );
}

export function ScanClient({
  userName,
  userId,
}: {
  userName: string | null;
  userId: string | null;
}) {
  const router = useRouter();
  const { lang, t } = useLang();
  const galleryRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLButtonElement>(null);
  const readingRef = useRef<HTMLParagraphElement>(null);
  const imageRef = useRef<ImageData | null>(null);
  const pickTokenRef = useRef(0);
  const focusPickerRef = useRef(false);
  // Ref guards: synchronous double-submit protection (button disabled is UI
  // only — Enter key / rapid taps can still re-enter the handler).
  const inFlightRef = useRef(false);
  const saveRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const [nama, setNama] = useState("");
  const [pesakitNames, setPesakitNames] = useState<string[]>([]);
  const [image, setImage] = useState<ImageData | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [stage, setStage] = useState<"pick" | "reading" | "review" | "saving">(
    "pick",
  );
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [slow, setSlow] = useState(false);
  const [namaPrefilled, setNamaPrefilled] = useState(false);
  // FE-03 review state (client-side only, never sent).
  const [acked, setAcked] = useState<Record<string, boolean>>({});
  const [aiIds, setAiIds] = useState<Set<string> | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);

  // Session-only, per-account draft key: another account in the same browser
  // never sees this user's draft, and closing the tab clears it.
  const draftKey = `ubatku:scan-draft:${userId ?? "anon"}`;

  // After 15s of real waiting, show the reassurance message. The bar stays
  // indeterminate — no fabricated percentage or countdown.
  useEffect(() => {
    if (stage !== "reading") return;
    readingRef.current?.focus();
    const id = window.setTimeout(() => setSlow(true), 15_000);
    return () => window.clearTimeout(id);
  }, [stage]);

  // After a photo is chosen, keep the picker label clear of the fixed bottom
  // nav: the preview above it can push the tile under the nav on small screens.
  useEffect(() => {
    if (!image) return;
    pickerRef.current?.scrollIntoView({ block: "nearest" });
  }, [image]);

  // Removal unmounts the X; focus the picker only after React commits the
  // reverted label/description so assistive tech announces the new state.
  useEffect(() => {
    if (image || !focusPickerRef.current) return;
    focusPickerRef.current = false;
    pickerRef.current?.focus();
  }, [image]);

  // Restore session draft + load existing patient names (once). The legacy
  // localStorage draft is removed, not restored — it predates per-account
  // separation and must not leak across accounts.
  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_DRAFT_KEY);
    } catch {}
    try {
      const raw = window.sessionStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw) as {
          stage?: string;
          nama?: string;
          extraction?: unknown;
        };
        if (draft.nama) setNama(draft.nama);
        if (draft.stage === "review" && looksLikeExtraction(draft.extraction)) {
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
  }, [draftKey]);

  // Persist the session draft whenever it changes (photo excluded — memory
  // only; a restored draft asks the user to re-check without the photo).
  useEffect(() => {
    try {
      if (stage === "review" && extraction) {
        window.sessionStorage.setItem(
          draftKey,
          JSON.stringify({ stage: "review", nama, extraction }),
        );
      } else if (stage === "pick" && nama) {
        window.sessionStorage.setItem(
          draftKey,
          JSON.stringify({ stage: "pick", nama }),
        );
      }
    } catch {
      // storage full/unavailable — drafts are best-effort
    }
  }, [stage, nama, extraction, draftKey]);

  const resetDraft = () => {
    try {
      window.sessionStorage.removeItem(draftKey);
    } catch {}
    pickTokenRef.current += 1;
    setPreparing(false);
    imageRef.current = null;
    focusPickerRef.current = false;
    setNama("");
    setImage(null);
    setExtraction(null);
    setStage("pick");
    setError(null);
    setRestored(false);
    setNamaPrefilled(false);
    setAcked({});
    setAiIds(null);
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
    // One conversion at a time: a newer pick or a removal invalidates this
    // result, so a slow decode can never replace a newer photo or resurrect
    // a removed one.
    const token = ++pickTokenRef.current;
    setPreparing(true);
    try {
      const data = await fileToCompressedBase64(file);
      if (token !== pickTokenRef.current || inFlightRef.current) return;
      if (data.imageBase64.length > 6_900_000) {
        setError(t.failTerlaluBesar);
        return;
      }
      imageRef.current = data;
      setImage(data);
      setStage("pick");
    } catch {
      if (token === pickTokenRef.current && !inFlightRef.current) {
        setError(t.gambarTidakSah);
      }
    } finally {
      if (token === pickTokenRef.current) setPreparing(false);
    }
  };

  // Remove the selected photo before it is read. The pick stage is the only
  // place this control renders; it is disabled while a photo is being prepared
  // or read. Focus returns after the state commit (see the effect above).
  const removePhoto = () => {
    pickTokenRef.current += 1; // a conversion still in flight must not reappear
    setPreparing(false);
    imageRef.current = null;
    setImage(null);
    setError(null);
    focusPickerRef.current = true;
  };

  // Reset the input after handling so selecting the SAME file again still
  // fires onChange (browsers skip duplicate selections otherwise).
  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    await pickFile(file);
  };

  const readLabel = async () => {
    if (!image || inFlightRef.current || preparing) return;
    const startedWith = image;
    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setSlow(false);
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
      // The photo changed while this response was in flight — never pair the
      // old extraction with the new photo.
      if (imageRef.current !== startedWith) return;
      if (!res.ok) {
        setError(apiErrorText(t, data?.error?.code));
        setStage("pick");
        return;
      }
      const result = data as ExtractionResult;
      setExtraction(result);
      // New extraction = new review: no acknowledgement carries over and
      // provenance comes from this response.
      setAcked({});
      setAiIds(new Set(result.items.map((i) => i.id)));
      // Prefill the patient name from the card/label when the user has not
      // typed one (transient field — the user reviews and can correct it).
      if (!nama.trim() && result.temujanji?.namaPesakit) {
        setNama(result.temujanji.namaPesakit);
        setNamaPrefilled(true);
      }
      setStage("review");
    } catch (e) {
      if (imageRef.current !== startedWith) return;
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
    if (!extraction || saveRef.current) return;
    // FE-03 gate: patient name, then per-medicine acknowledgement and
    // required fields, then appointment date — with a distinct message for
    // each reason so the user knows exactly what to fix.
    if (!nama.trim()) {
      setError(t.isiNamaDahulu);
      return;
    }
    const st = reviewStatus(extraction, acked);
    if (st.medsCount > 0 && (st.anyMissing || !st.allAcked)) {
      setError(t.gateNeedReview);
      return;
    }
    if (st.medsCount === 0 && !st.hasAppointment) {
      setError(t.gateEmpty);
      return;
    }
    if (st.hasAppointment && !st.appointmentDateValid) {
      setError(t.gateApptDate);
      return;
    }
    saveRef.current = true;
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
        setError(apiErrorText(t, analyzeData?.error?.code));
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
        throw new Error(created?.error?.code ?? "create-failed");

      const saved = await fetch(`/api/rekod/${created.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          extraction: analyzeData.extraction ?? extraction,
          jadual: analyzeData,
        }),
      });
      if (!saved.ok) throw new Error("save-failed");

      // Success — clear the draft.
      try {
        window.sessionStorage.removeItem(draftKey);
      } catch {}
      router.push(`/jadual/${created.id}`);
    } catch (e) {
      setError(
        e instanceof Error &&
          (e.message === "save-failed" || e.message === "create-failed")
          ? t.failed
          : e instanceof Error && e.message !== ""
            ? apiErrorText(t, e.message)
            : t.masalahRangkaian,
      );
      setStage("review");
    } finally {
      saveRef.current = false;
    }
  };

  const onNamaChange = (value: string) => {
    setNama(value);
    // A user edit replaces the extraction prefill; hide its warning.
    setNamaPrefilled(false);
  };

  const pesakitInput = (id: string) => (
    <div>
      <PatientPicker
        id={id}
        label={t.patientName}
        value={nama}
        onChange={onNamaChange}
        options={pesakitNames}
        placeholder={t.namaPlaceholder}
        hint={t.pesakitAda}
        showListLabel={t.tunjukSenaraiPesakit}
        existingLabel={t.pesakitSediaAda}
        noMatchLabel={t.tiadaPesakitSepadan}
        disabled={stage === "reading" || stage === "saving"}
      />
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

  // Source photo beside the fields: original detail (not the compressed
  // upload), always the photo that produced THIS extraction.
  const photoCard = (
    <div className="rounded-2xl border-2 border-teal-900/80 bg-white p-3 shadow-[4px_4px_0_0_rgba(19,78,74,0.12)] lg:sticky lg:top-6">
      {image ? (
        <>
          <img
            src={image.original}
            alt={t.altPreview}
            onClick={() => setViewerOpen(true)}
            className="mx-auto max-h-64 cursor-zoom-in rounded-lg lg:max-h-[60vh]"
          />
          <button
            type="button"
            onClick={() => setViewerOpen(true)}
            className="mt-3 w-full rounded-xl border-2 border-teal-800 bg-white px-4 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <ZoomIn
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.enlargePhoto}
          </button>
        </>
      ) : (
        <p className="p-3 text-base text-gray-600">{t.photoUnavailable}</p>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col pb-20">
      <header className="flex flex-wrap items-center justify-between gap-y-2 border-b-2 border-teal-900/15 bg-white/80 backdrop-blur px-5 py-3">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="min-h-[44px] px-2 text-sm font-semibold text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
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
            onClick={() => signOut({ redirectTo: "/" })}
            className="min-h-[44px] px-2 text-sm font-medium text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            {t.logout}
          </button>
          <LangToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-5 py-6">
        {/* Pick stage keeps the app-wide centred 672px column; the review
            stage widens to the photo-beside-fields grid. */}
        <div
          className={
            stage === "review" || stage === "saving" ? "" : "mx-auto max-w-2xl"
          }
        >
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
              <p className="text-sm text-teal-900">{t.draftRestored}</p>
              <button
                type="button"
                onClick={resetDraft}
                className="min-h-[44px] px-2 text-sm font-semibold text-teal-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.buangDraf}
              </button>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-lg border-2 border-red-400 bg-red-50 p-3 text-sm text-red-800"
            >
              {error}
            </p>
          )}
        </div>

        {stage === "pick" || stage === "reading" ? (
          <div className="mx-auto mt-6 max-w-2xl space-y-5">
            {pesakitInput("nama")}

            {image ? (
              <div className="relative rounded-2xl border-2 border-teal-900/80 bg-white p-3 shadow-[4px_4px_0_0_rgba(19,78,74,0.12)]">
                <button
                  type="button"
                  onClick={removePhoto}
                  disabled={stage === "reading" || preparing}
                  aria-label={t.buangFoto}
                  title={t.buangFoto}
                  className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full border-2 border-teal-800 bg-white text-teal-900 shadow-[2px_2px_0_0_rgba(19,78,74,0.25)] hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 disabled:pointer-events-none disabled:opacity-40"
                >
                  <X className="h-6 w-6" strokeWidth={2.5} aria-hidden />
                </button>
                <img
                  src={image.preview}
                  alt={t.altPreview}
                  onLoad={() =>
                    pickerRef.current?.scrollIntoView({ block: "nearest" })
                  }
                  className="mx-auto max-h-48 rounded-lg"
                />
                <p className="mt-2 text-center text-base text-teal-900">
                  {t.gambarSedia}
                </p>
              </div>
            ) : (
              <p id="scan-pick-hint" className="text-[17.6px] text-gray-600">
                {t.pickImage}
              </p>
            )}

            {preparing && (
              <p
                role="status"
                aria-live="polite"
                className="text-sm font-medium text-teal-800"
              >
                {t.menyediakanGambar}
              </p>
            )}

            {/* One website picker: the empty state is the large dotted tile;
                once a photo is selected, the replace action is a normal row
                button matching Manual Entry. The dotted frame is a
                radial-gradient so the dots keep an even, readable spacing. */}
            {image ? (
              <button
                id="scan-photo-picker"
                ref={pickerRef}
                type="button"
                disabled={stage === "reading" || preparing}
                onClick={() => galleryRef.current?.click()}
                className="w-full rounded-xl border-2 border-teal-800 bg-white px-6 py-3 text-base font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.2)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                <ImagePlus
                  className="mr-1 inline h-5 w-5"
                  strokeWidth={2.5}
                  aria-hidden
                />{" "}
                {t.pilihFotoLain}
              </button>
            ) : (
              <button
                id="scan-photo-picker"
                ref={pickerRef}
                type="button"
                disabled={stage === "reading" || preparing}
                aria-describedby="scan-pick-hint"
                onClick={() => galleryRef.current?.click()}
                style={{
                  backgroundImage:
                    "radial-gradient(circle, #134e4a 2px, transparent 2.2px)",
                  backgroundSize: "12px 12px",
                  backgroundPosition: "-4px -4px",
                }}
                className="group mx-auto flex aspect-square w-4/5 rounded-2xl p-1 shadow-[4px_4px_0_0_rgba(19,78,74,0.25)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                <span className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-xl bg-white px-6 py-8 transition-colors group-hover:bg-teal-50">
                  <DocumentsIllustration className="h-16 w-16" />
                  <span className="text-lg font-semibold leading-snug text-teal-900">
                    {t.pilihFotoTemujanji}
                  </span>
                </span>
              </button>
            )}
            <input
              ref={galleryRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={onFileChange}
            />
            <p className={hintCls}>{t.imageHint}</p>

            {stage === "reading" ? (
              <div className="rounded-xl border-2 border-teal-900/80 bg-white p-4 shadow-[4px_4px_0_0_rgba(19,78,74,0.12)]">
                <div role="status" aria-live="polite">
                  <p
                    ref={readingRef}
                    tabIndex={-1}
                    className="text-lg font-semibold text-teal-900 focus:outline-none"
                  >
                    {t.membacaLabel}
                  </p>
                  <IndeterminateProgress label={t.membacaLabel} />
                  {slow && (
                    <p className="mt-2 text-base text-gray-600">
                      {t.masihMembaca}
                    </p>
                  )}
                </div>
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
                  disabled={preparing}
                  className="w-full rounded-xl border-2 border-teal-800 bg-teal-700 px-6 py-4 text-lg font-semibold text-white shadow-[3px_3px_0_0_rgba(19,78,74,0.4)] transition-transform hover:bg-teal-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  {error ? t.cubaSemula : t.readLabel}
                </button>
              )
            )}

            <div className="pt-1 text-center">
              <button
                type="button"
                disabled={stage === "reading" || preparing}
                onClick={() => {
                  setExtraction({
                    items: [],
                    temujanji: null,
                    amaranKabur: [],
                    perluSemak: false,
                  });
                  setAcked({});
                  setAiIds(new Set());
                  setStage("review");
                  setError(null);
                }}
                className="w-full rounded-xl border-2 border-teal-800 bg-white px-6 py-3 text-base font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.2)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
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
            <div className="mt-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 xl:gap-8">
              <div className="mb-6 lg:mb-0">
                {/* Same label style/spacing as the form column so the two
                    columns' labels and boxes start at the same level. */}
                <h2 className={labelCls}>{t.photoTitle}</h2>
                {photoCard}
              </div>

              <div className="space-y-6">
                {pesakitInput("nama2")}

                <RekodEditor
                  extraction={extraction}
                  onChange={setExtraction}
                  acked={acked}
                  onAckChange={(key, value) =>
                    setAcked((prev) => ({ ...prev, [key]: value }))
                  }
                  aiIds={aiIds ?? undefined}
                  hasPhoto={!!image}
                  disabled={stage === "saving"}
                />

                <button
                  type="button"
                  disabled={stage === "saving"}
                  onClick={confirmAndGenerate}
                  className="w-full rounded-xl border-2 border-teal-800 bg-teal-700 px-6 py-4 text-lg font-semibold text-white shadow-[3px_3px_0_0_rgba(19,78,74,0.4)] transition-transform hover:bg-teal-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  {stage === "saving" ? t.generating : t.confirm}
                </button>

                <button
                  type="button"
                  onClick={resetDraft}
                  disabled={stage === "saving"}
                  className="w-full min-h-[44px] text-sm font-medium text-gray-500 underline disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  {t.buangDraf}
                </button>
              </div>
            </div>
          )
        )}
      </main>

      <PhotoViewer
        src={image?.original ?? ""}
        alt={t.altPreview}
        open={viewerOpen && !!image}
        onClose={() => setViewerOpen(false)}
      />
    </div>
  );
}

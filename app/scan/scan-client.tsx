"use client";

// UbatKu — scan: pick photo (website file picker) → /api/extract → review & confirm
// (shared RekodEditor + FE-03 gate) → /api/analyze → save record.
// FE-03: the original photo stays beside the fields during review (zoomable
// via PhotoViewer), each medicine needs a content-keyed acknowledgement
// before generating, and the draft is session-only and per-account (never
// another user's medication details, never persisted beyond the tab).
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import {
  ArrowLeft,
  Camera,
  CircleCheck,
  Pencil,
  X,
  ZoomIn,
} from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DocumentsIllustration } from "@/components/documents-illustration";
import { IndeterminateProgress } from "@/components/indeterminate-progress";
import { PatientPicker } from "@/components/patient-picker";
import { PhotoViewer } from "@/components/photo-viewer";
import { RekodEditor } from "@/components/rekod-editor";
import { ScanLabelAnimation } from "@/components/scan-label-animation";
import { StepProgress } from "@/components/stepper";
import { fileToCompressedBase64, type ImageData } from "@/lib/image";
import { apiErrorText } from "@/lib/i18n";
import {
  firstReviewProblem,
  focusReviewProblem,
  reviewStatus,
} from "@/lib/review";
import { hintCls } from "@/lib/ui";
import type { ExtractionResult, Jadual, Rekod } from "@/shared/types";

const LEGACY_DRAFT_KEY = "ubatku:scan-draft"; // pre-FE-03 localStorage draft
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const READ_TIMEOUT_MS = 90_000;

/** Exact inputs a generated schedule belongs to. */
function submissionKey(
  extraction: ExtractionResult,
  nama: string,
  lang: string,
): string {
  return JSON.stringify({ nama: nama.trim(), lang, extraction });
}

// Session-stored drafts are untrusted input (OWASP): check the shape before
// rendering, and drop anything malformed instead of crashing the review.
function looksLikeExtraction(v: unknown): v is ExtractionResult {
  if (typeof v !== "object" || v === null) return false;
  const e = v as Record<string, unknown>;
  if (!Array.isArray(e.items) || !Array.isArray(e.amaranKabur)) return false;
  if (e.temujanji != null) {
    if (typeof e.temujanji !== "object") return false;
    if (typeof (e.temujanji as Record<string, unknown>).tarikh !== "string") {
      return false;
    }
  }
  return e.items.every((it) => {
    if (typeof it !== "object" || it === null) return false;
    const item = it as Record<string, unknown>;
    return (
      ["id", "namaLabel", "dos", "kekerapan"].every(
        (f) => typeof item[f] === "string",
      ) &&
      Array.isArray(item.masaCadangan) &&
      item.masaCadangan.every((s) => typeof s === "string") &&
      (item.arahan == null || typeof item.arahan === "string") &&
      (item.tempoh == null || typeof item.tempoh === "string") &&
      (item.confidence === "high" || item.confidence === "low")
    );
  });
}

function looksLikeJadual(v: unknown): v is Jadual {
  if (typeof v !== "object" || v === null) return false;
  const j = v as {
    jadualHarian?: unknown;
    teranganUbat?: unknown;
    ringkasan?: unknown;
    disclaimer?: unknown;
  };
  return (
    Array.isArray(j.jadualHarian) &&
    typeof j.ringkasan === "string" &&
    typeof j.disclaimer === "string" &&
    typeof j.teranganUbat === "object" &&
    j.teranganUbat !== null
  );
}

export function ScanClient({
  userName,
  userId,
  initialManual = false,
}: {
  userName: string | null;
  userId: string | null;
  /** Server-read ?manual=1 — opens the existing manual-entry flow. */
  initialManual?: boolean;
}) {
  const router = useRouter();
  const { lang, t } = useLang();
  const galleryRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLButtonElement>(null);
  const readingRef = useRef<HTMLParagraphElement>(null);
  const readingCardRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<ImageData | null>(null);
  const pickTokenRef = useRef(0);
  const focusPickerRef = useRef(false);
  const hydratedKeyRef = useRef<string | null>(null);
  const lastManualPropRef = useRef(initialManual);
  // Ref guards: synchronous double-submit protection (button disabled is UI
  // only — Enter key / rapid taps can still re-enter the handler).
  const inFlightRef = useRef(false);
  const saveRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const sampleRef = useRef(false);

  const [nama, setNama] = useState("");
  const [pesakitOptions, setPesakitOptions] = useState<
    { id: string; label: string }[]
  >([]);
  const [image, setImage] = useState<ImageData | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [stage, setStage] = useState<
    "pick" | "reading" | "review" | "analyzing" | "creating" | "saving"
  >(initialManual ? "review" : "pick");
  const prevStageRef = useRef(stage);
  const [extraction, setExtraction] = useState<ExtractionResult | null>(
    initialManual
      ? { items: [], temujanji: null, amaranKabur: [], perluSemak: false }
      : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [slow, setSlow] = useState(false);
  const [namaPrefilled, setNamaPrefilled] = useState(false);
  // FE-03 review state (client-side only, never sent).
  const [acked, setAcked] = useState<Record<string, boolean>>({});
  const [aiIds, setAiIds] = useState<Set<string> | null>(
    initialManual ? new Set() : null,
  );
  const [viewerOpen, setViewerOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  // Phase 2: retain a generated schedule / created record across a retry.
  // `analysisKey` is the exact patient+content+lang the schedule was built
  // from; any edit makes it stale and forces a fresh analyze. `createdNama`
  // guards against attaching a different patient to an already-created row.
  const [analysis, setAnalysis] = useState<
    (Jadual & { extraction?: ExtractionResult }) | null
  >(null);
  const [analysisKey, setAnalysisKey] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [createdNama, setCreatedNama] = useState<string | null>(null);
  // An existing record explicitly chosen from the patient list. Saving then
  // UPDATES that record (newest label replaces its schedule) instead of
  // creating a duplicate. Only valid while the name still matches the pick.
  const [pickedRekod, setPickedRekod] = useState<{
    id: string;
    nama: string;
  } | null>(null);
  const [saveError, setSaveError] = useState<
    "analyze" | "create" | "save" | null
  >(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState(false);

  // Session-only, per-account draft key: another account in the same browser
  // never sees this user's draft, and closing the tab clears it.
  const draftKey = `ubatku:scan-draft:${userId ?? "anon"}`;

  // After 15s of real waiting, show the reassurance message. The bar stays
  // indeterminate — no fabricated percentage or countdown.
  useEffect(() => {
    if (stage !== "reading") return;
    readingRef.current?.focus();
    requestAnimationFrame(() =>
      readingCardRef.current?.scrollIntoView({ block: "nearest" }),
    );
    const id = window.setTimeout(() => setSlow(true), 15_000);
    return () => window.clearTimeout(id);
  }, [stage]);

  // Reading unmounts the focused status on success/error/cancel. Move focus
  // to the next stable target so keyboard/screen-reader users do not fall back
  // to <body> and lose the review/error context.
  useEffect(() => {
    const previous = prevStageRef.current;
    if (previous === "reading") {
      if (stage === "review") {
        requestAnimationFrame(() => document.getElementById("nama2")?.focus());
      } else if (stage === "pick") {
        requestAnimationFrame(() =>
          document.getElementById("scan-error")?.focus(),
        );
      }
    }
    prevStageRef.current = stage;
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

  // Restore the session draft + patient names once per account key. Activity
  // re-runs effects when a preserved page is revealed; without this guard a
  // reveal would overwrite unsaved review entries and falsely mark a photo
  // draft as "restored without the original photo".
  useEffect(() => {
    if (hydratedKeyRef.current === draftKey) return;
    hydratedKeyRef.current = draftKey;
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
          createdId?: unknown;
          createdNama?: unknown;
          pickedRekod?: unknown;
          aiIds?: unknown;
          analysis?: unknown;
          analysisKey?: unknown;
        };
        if (draft.nama) setNama(draft.nama);
        if (draft.stage === "review" && looksLikeExtraction(draft.extraction)) {
          setExtraction(draft.extraction);
          setStage("review");
          setRestored(true);
          if (
            Array.isArray(draft.aiIds) &&
            draft.aiIds.every((v) => typeof v === "string")
          ) {
            setAiIds(new Set(draft.aiIds));
          }
          if (
            typeof draft.analysisKey === "string" &&
            looksLikeJadual(draft.analysis)
          ) {
            setAnalysis(
              draft.analysis as Jadual & { extraction?: ExtractionResult },
            );
            setAnalysisKey(draft.analysisKey);
          }
          // A known created record id survives reload/route eviction, so a
          // retry can PATCH that row instead of creating a duplicate. If the
          // create response was lost, no id exists — backend idempotency is
          // still required for absolute safety.
          if (typeof draft.createdId === "string") {
            setCreatedId(draft.createdId);
          }
          if (typeof draft.createdNama === "string") {
            setCreatedNama(draft.createdNama);
          }
          // A picked existing record survives the reload too, so the
          // save still updates it instead of duplicating.
          const picked = draft.pickedRekod as
            { id?: unknown; nama?: unknown } | null | undefined;
          if (
            picked &&
            typeof picked.id === "string" &&
            typeof picked.nama === "string"
          ) {
            setPickedRekod({ id: picked.id, nama: picked.nama });
          }
        }
      }
    } catch {
      // ignore corrupt drafts
    }
    setHydrated(true);
    fetch("/api/rekod")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (!Array.isArray(data)) {
          setPesakitOptions([]);
          return;
        }
        // Deduplicate by patient name (repeated scans used to leave
        // same-name records): picking a name updates the newest record
        // that carries it — the first entry of the list.
        const byNama = new Map<string, { id: string; label: string }>();
        for (const r of data as Rekod[]) {
          if (!byNama.has(r.nama))
            byNama.set(r.nama, { id: r.id, label: r.nama });
        }
        setPesakitOptions([...byNama.values()]);
      })
      .catch(() => {});
  }, [draftKey]);

  // Persist the session draft whenever it changes (photo excluded — memory
  // only; a restored draft asks the user to re-check without the photo).
  // In-flight save stages keep the review draft so a failure never loses the
  // user's work; a completed reset removes the key instead of leaving a stale
  // name behind.
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (
        (stage === "review" ||
          stage === "analyzing" ||
          stage === "creating" ||
          stage === "saving") &&
        extraction
      ) {
        window.sessionStorage.setItem(
          draftKey,
          JSON.stringify({
            stage: "review",
            nama,
            extraction,
            createdId,
            createdNama,
            pickedRekod,
            aiIds: aiIds ? [...aiIds] : null,
            analysis,
            analysisKey,
          }),
        );
      } else if (stage === "pick" && nama) {
        window.sessionStorage.setItem(
          draftKey,
          JSON.stringify({ stage: "pick", nama }),
        );
      } else {
        window.sessionStorage.removeItem(draftKey);
      }
    } catch {
      // storage full/unavailable — drafts are best-effort
    }
  }, [
    hydrated,
    stage,
    nama,
    extraction,
    draftKey,
    createdId,
    createdNama,
    pickedRekod,
    aiIds,
    analysis,
    analysisKey,
  ]);

  const clearPipeline = () => {
    setAnalysis(null);
    setAnalysisKey(null);
    setCreatedId(null);
    setCreatedNama(null);
    setPickedRekod(null);
    setSaveError(null);
    setConfirmReset(false);
  };

  // Clear all in-memory state. Called on an explicit Start over and after a
  // successful save; the latter must reset before navigation because Next's
  // Activity preserves this page's state when the user returns to /scan.
  const resetInMemory = () => {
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
    setViewerOpen(false);
    clearPipeline();
  };

  const resetDraft = () => {
    try {
      window.sessionStorage.removeItem(draftKey);
    } catch {}
    resetInMemory();
  };

  const finishSaved = (id: string) => {
    try {
      window.sessionStorage.removeItem(draftKey);
    } catch {}
    resetInMemory();
    // Let the fresh picker commit before Next snapshots this route in
    // Activity; pushing in the same tick can preserve the old saving state
    // and revive a disabled form on browser Back. A soft navigation away
    // during the save must not redirect the user later.
    window.setTimeout(() => {
      if (window.location.pathname === "/scan") router.push(`/jadual/${id}`);
    }, 0);
  };

  const requestReset = () => setConfirmReset(true);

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
      clearPipeline();
      setRestored(false);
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
    // FE-03 gate: patient name, then per-medicine completeness and
    // acknowledgement, then appointment date. The same helper decides where
    // focus goes, so the reason is never only at the top of a long form.
    if (!nama.trim()) {
      setError(t.isiNamaDahulu);
      focusReviewProblem({ elementId: "nama2", reason: "patient" });
      return;
    }
    const st = reviewStatus(extraction, acked);
    if (st.medsCount === 0 && !st.hasAppointment) {
      setError(t.gateEmpty);
      focusReviewProblem({ elementId: "tambah-ubat", reason: "field" });
      return;
    }
    if (st.hasAppointment && !st.appointmentDateValid) {
      setError(t.gateApptDate);
      focusReviewProblem({ elementId: "temujanji-tarikh", reason: "date" });
      return;
    }
    if (st.medsCount > 0 && (st.anyMissing || !st.allAcked)) {
      setError(t.gateNeedReview);
      focusReviewProblem(
        firstReviewProblem(extraction, acked, {
          patientName: nama,
          patientInputId: "nama2",
        }),
      );
      return;
    }

    const key = submissionKey(extraction, nama, lang);
    let generated = analysis && analysisKey === key ? analysis : null;
    // A pick whose name no longer matches the typed name is stale: it must
    // never attach this content to another patient's record.
    if (pickedRekod && pickedRekod.nama !== nama.trim()) {
      setPickedRekod(null);
    }
    // An explicitly picked existing record is updated in place (newest
    // label replaces its schedule) — but only while the name still matches
    // the pick, so an edited name can never attach to someone else's row.
    const pickedId =
      pickedRekod && pickedRekod.nama === nama.trim() ? pickedRekod.id : null;
    let recordId =
      pickedId ?? (createdId && createdNama === nama.trim() ? createdId : null);

    // A record created for a different patient must never receive this
    // patient's reviewed content. Leave the uncertain record for manual
    // cleanup (the frontend must not delete it automatically) and create a
    // new one for the corrected name — unless the user has since picked an
    // existing record for exactly this name, in which case that pick wins.
    if (createdId && createdNama !== nama.trim() && !pickedId) {
      setCreatedId(null);
      setCreatedNama(null);
      setAnalysis(null);
      setAnalysisKey(null);
      generated = null;
      recordId = null;
    } else if (createdId && createdNama !== nama.trim()) {
      // A valid pick replaces the stale create; drop only the create state.
      setCreatedId(null);
      setCreatedNama(null);
    }

    saveRef.current = true;
    setError(null);
    setSaveError(null);
    let step: "analyze" | "create" | "save" = "analyze";
    try {
      // 1. Generate the schedule only when no fresh result for these exact
      // inputs exists. A failed create/PATCH retry reuses the generated plan.
      if (!generated) {
        step = "analyze";
        setStage("analyzing");
        const analyzeRes = await fetch("/api/analyze", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ extraction, lang }),
        });
        const analyzeData = await analyzeRes.json();
        if (!analyzeRes.ok) {
          setError(apiErrorText(t, analyzeData?.error?.code));
          setSaveError("analyze");
          setStage("review");
          return;
        }
        generated = analyzeData as Jadual & { extraction?: ExtractionResult };
        setAnalysis(generated);
        setAnalysisKey(key);
      }

      // 2. Create only when no known record id exists. If the server created
      // a record but the response was lost, the client cannot know its id;
      // retrying may create a duplicate. Frontend code alone cannot make this
      // idempotent without a backend idempotency key.
      if (!recordId) {
        step = "create";
        setStage("creating");
        const createRes = await fetch("/api/rekod", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ nama: nama.trim(), lang }),
        });
        const created = await createRes.json();
        if (!createRes.ok) {
          setError(apiErrorText(t, created?.error?.code));
          setSaveError("create");
          setStage("review");
          return;
        }
        recordId = created.id as string;
        setCreatedId(recordId);
        setCreatedNama(nama.trim());
      }

      // 3. Save the confirmed extraction + generated schedule to that exact
      // record. An unchanged retry uses PATCH only — one create, no re-analyze.
      step = "save";
      setStage("saving");
      const saved = await fetch(`/api/rekod/${recordId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          nama: nama.trim(),
          lang,
          extraction: generated.extraction ?? extraction,
          jadual: generated,
        }),
      });
      if (!saved.ok) {
        // The record was deleted elsewhere: clear the stale ids so the next
        // retry creates a fresh record instead of PATCHing a 404 forever.
        if (saved.status === 404) {
          setCreatedId(null);
          setCreatedNama(null);
          setPickedRekod(null);
        }
        const body = await saved.json().catch(() => null);
        throw new Error(
          body?.error?.code ? `api:${body.error.code}` : "save-failed",
        );
      }

      // Success — clear the draft and all in-memory state before navigating.
      // Without this, Activity restores the disabled "saving" form when the
      // user returns to the Scan tab.
      finishSaved(recordId);
    } catch (e) {
      setError(
        e instanceof Error && e.message.startsWith("api:")
          ? apiErrorText(t, e.message.slice(4))
          : e instanceof Error && e.message === "save-failed"
            ? t.failed
            : t.masalahRangkaian,
      );
      setSaveError(step);
      setStage("review");
    } finally {
      saveRef.current = false;
    }
  };

  const onNamaChange = (value: string) => {
    setNama(value);
    // A user edit replaces the extraction prefill; hide its warning and any
    // stale gate/save summary (field-level errors update live).
    setNamaPrefilled(false);
    setError(null);
  };

  const startManual = useCallback(() => {
    setAnalysis(null);
    setAnalysisKey(null);
    setCreatedId(null);
    setCreatedNama(null);
    setSaveError(null);
    setConfirmReset(false);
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
    setRestored(false);
    setNamaPrefilled(false);
  }, []);

  // F1: load the bundled synthetic label through the same pickFile path as a
  // real photo. No API call here — extraction still needs the explicit
  // "Baca label / kad" tap, so the sample never spends ILMU credit on load.
  const loadSample = async () => {
    if (stage === "reading" || preparing || sampleRef.current) return;
    sampleRef.current = true;
    setError(null);
    setPreparing(true);
    setSampleBusy(true);
    try {
      const res = await fetch("/samples/contoh-label.png");
      if (!res.ok) throw new Error("sample");
      const blob = await res.blob();
      const file = new File([blob], "contoh-label.png", {
        type: blob.type || "image/png",
      });
      await pickFile(file);
    } catch {
      setError(t.contohGagal);
    } finally {
      sampleRef.current = false;
      setSampleBusy(false);
      setPreparing(false);
    }
  };

  // A client-side navigation to ?manual=1 can reuse this preserved page.
  // Open manual entry only on a false→true transition; Activity reveals keep
  // the existing state, and an unfinished draft is restored rather than
  // silently overwritten.
  useEffect(() => {
    if (initialManual && !lastManualPropRef.current) {
      let restoredDraft = false;
      try {
        const raw = window.sessionStorage.getItem(draftKey);
        if (raw) {
          const draft = JSON.parse(raw) as {
            stage?: string;
            nama?: string;
            extraction?: unknown;
            createdId?: unknown;
            createdNama?: unknown;
            pickedRekod?: unknown;
            aiIds?: unknown;
            analysis?: unknown;
            analysisKey?: unknown;
          };
          if (
            draft.stage === "review" &&
            looksLikeExtraction(draft.extraction)
          ) {
            if (draft.nama) setNama(draft.nama);
            setExtraction(draft.extraction);
            setStage("review");
            setRestored(true);
            if (
              Array.isArray(draft.aiIds) &&
              draft.aiIds.every((v) => typeof v === "string")
            ) {
              setAiIds(new Set(draft.aiIds));
            }
            if (
              typeof draft.analysisKey === "string" &&
              looksLikeJadual(draft.analysis)
            ) {
              setAnalysis(
                draft.analysis as Jadual & { extraction?: ExtractionResult },
              );
              setAnalysisKey(draft.analysisKey);
            }
            if (typeof draft.createdId === "string") {
              setCreatedId(draft.createdId);
            }
            if (typeof draft.createdNama === "string") {
              setCreatedNama(draft.createdNama);
            }
            const picked = draft.pickedRekod as
              { id?: unknown; nama?: unknown } | null | undefined;
            if (
              picked &&
              typeof picked.id === "string" &&
              typeof picked.nama === "string"
            ) {
              setPickedRekod({ id: picked.id, nama: picked.nama });
            }
            restoredDraft = true;
          }
        }
      } catch {
        // fall back to a fresh manual review
      }
      if (!restoredDraft) startManual();
    }
    lastManualPropRef.current = initialManual;
  }, [initialManual, draftKey, startManual]);

  const busy =
    stage === "analyzing" || stage === "creating" || stage === "saving";
  const currentReview = extraction ? reviewStatus(extraction, acked) : null;
  const appointmentOnly =
    currentReview != null &&
    currentReview.medsCount === 0 &&
    currentReview.hasAppointment &&
    currentReview.appointmentDateValid;

  const pesakitInput = (id: string) => (
    <div>
      <PatientPicker
        id={id}
        label={t.patientName}
        value={nama}
        onChange={onNamaChange}
        onPick={(option) =>
          setPickedRekod({ id: option.id, nama: option.label })
        }
        options={pesakitOptions}
        placeholder={t.namaPlaceholder}
        showListLabel={t.tunjukSenaraiPesakit}
        existingLabel={t.pesakitSediaAda}
        noMatchLabel={t.tiadaPesakitSepadan}
        disabled={stage === "reading" || busy}
      />
      {pickedRekod && pickedRekod.nama === nama.trim() ? (
        <p
          role="status"
          className="mt-2 flex items-start gap-2 rounded-lg border-2 border-teal-700 bg-teal-50 p-3 text-base font-medium text-teal-900"
        >
          <CircleCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-teal-700"
            strokeWidth={2.5}
            aria-hidden
          />
          <span className="min-w-0">{t.rekodAkanDikemasKini}</span>
        </p>
      ) : nama.trim() &&
        pesakitOptions.some(
          (option) => option.label === nama.trim() && option.label !== "",
        ) ? (
        <p className="mt-2 flex items-start gap-2 text-base text-amber-800">
          <Pencil
            className="mt-0.5 h-5 w-5 shrink-0"
            strokeWidth={2.5}
            aria-hidden
          />
          <span className="min-w-0">{t.namaSepadanPesakit}</span>
        </p>
      ) : null}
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
        <div className="p-3">
          <p className="text-base text-gray-600">{t.photoUnavailable}</p>
          <button
            type="button"
            onClick={requestReset}
            disabled={busy}
            className="mt-3 min-h-[44px] w-full rounded-xl border-2 border-teal-800 bg-white px-4 py-2 text-base font-semibold text-teal-900 hover:bg-teal-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            {t.startOverPhoto}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col pb-[calc(6rem_+_env(safe-area-inset-bottom))]">
      <header className="flex flex-wrap items-center justify-between gap-y-2 border-b-2 border-teal-900/15 bg-white/80 backdrop-blur px-5 py-3">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-base font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          <ArrowLeft
            className="h-8 w-8 shrink-0"
            strokeWidth={2.5}
            aria-hidden
          />{" "}
          {t.back}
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
        <div className={busy || stage === "review" ? "" : "mx-auto max-w-2xl"}>
          <h1 className="font-display flex items-center gap-3 text-xl font-bold text-teal-900">
            <Camera
              className="h-8 w-8 text-teal-700"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.scanTitle}
          </h1>

          <StepProgress
            current={stage === "pick" || stage === "reading" ? 1 : 2}
          />

          {restored && stage === "review" && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-teal-800/60 bg-teal-100 p-3">
              <p className="text-sm text-teal-900">{t.draftRestored}</p>
              <button
                type="button"
                onClick={requestReset}
                className="min-h-[44px] rounded-lg border-2 border-red-800 bg-white px-4 py-2 text-base font-semibold text-red-800 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
              >
                {t.buangDraf}
              </button>
            </div>
          )}

          {confirmReset && (
            <div
              role="group"
              aria-label={t.startOverConfirm}
              className="relative mt-4 rounded-xl border-2 border-red-400 bg-red-50 p-4"
            >
              <button
                type="button"
                autoFocus
                aria-label={t.keepReviewing}
                aria-describedby="scan-start-over-title scan-start-over-body"
                title={t.keepReviewing}
                onClick={() => {
                  setConfirmReset(false);
                  requestAnimationFrame(() =>
                    document.getElementById("scan-start-over")?.focus(),
                  );
                }}
                className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full border-2 border-teal-800 bg-white text-teal-900 shadow-[2px_2px_0_0_rgba(19,78,74,0.25)] hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                <X className="h-6 w-6" strokeWidth={2.5} aria-hidden />
              </button>
              <div className="pr-12">
                <p
                  id="scan-start-over-title"
                  className="text-base font-semibold text-red-900"
                >
                  {t.startOverConfirm}
                </p>
                <p
                  id="scan-start-over-body"
                  className="mt-1 text-base text-red-900"
                >
                  {t.startOverBody}
                </p>
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={resetDraft}
                  className="min-h-[44px] rounded-xl border-2 border-red-900 bg-red-700 px-5 py-3 text-base font-semibold text-white shadow-[3px_3px_0_0_rgba(153,27,27,0.35)] transition-transform hover:bg-red-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
                >
                  {t.startOverYes}
                </button>
              </div>
            </div>
          )}

          {(stage === "pick" || stage === "reading") && error && (
            <p
              id="scan-error"
              tabIndex={-1}
              role="alert"
              className="mt-4 rounded-lg border-2 border-red-400 bg-red-50 p-3 text-sm text-red-800 focus:outline-none"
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
                  onClick={() => setConfirmRemovePhoto(true)}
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
                <button
                  id="scan-photo-picker"
                  ref={pickerRef}
                  type="button"
                  disabled={stage === "reading" || preparing}
                  onClick={() => galleryRef.current?.click()}
                  className="mx-auto mt-2.5 flex min-h-[44px] items-center px-2 text-base font-semibold text-teal-700 underline decoration-teal-700/40 underline-offset-2 hover:text-teal-900 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  {t.pilihFotoLain}
                </button>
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
                once a photo is selected, the replace action stays tucked
                inside the photo card so it does not compete with the primary
                actions. The dotted frame is a radial-gradient so the dots
                keep an even, readable spacing. */}
            {!image && (
              <div className="py-2">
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
                  className="group mx-auto flex aspect-square w-4/5 max-w-[360px] rounded-2xl p-1 shadow-[4px_4px_0_0_rgba(19,78,74,0.25)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  <span className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-xl bg-white px-6 py-8 transition-colors group-hover:bg-teal-50">
                    <DocumentsIllustration className="h-16 w-16" />
                    <span className="text-lg font-semibold leading-snug text-teal-900">
                      {t.pilihFotoTemujanji}
                    </span>
                    <span className="text-base text-gray-600">
                      {t.pilihFotoHint}
                    </span>
                  </span>
                </button>
              </div>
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
              <div
                ref={readingCardRef}
                className="rounded-xl border-2 border-teal-900/80 bg-white p-4 shadow-[4px_4px_0_0_rgba(19,78,74,0.12)]"
              >
                <div role="status" aria-live="polite">
                  <div className="flex items-center gap-3">
                    <ScanLabelAnimation className="pointer-events-none h-12 w-12 shrink-0 min-[360px]:h-14 min-[360px]:w-14 lg:h-16 lg:w-16" />
                    <p
                      ref={readingRef}
                      tabIndex={-1}
                      className="min-w-0 flex-1 text-lg font-semibold text-teal-900 focus:outline-none"
                    >
                      {t.membacaLabel}
                    </p>
                  </div>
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
                  className="mt-3 w-full rounded-xl border-2 border-amber-400 bg-amber-50 px-6 py-3 text-base font-semibold text-amber-800 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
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
                  className="w-full rounded-xl border-2 border-teal-800 bg-teal-700 px-6 py-4 text-base font-semibold text-white shadow-[3px_3px_0_0_rgba(19,78,74,0.4)] transition-transform hover:bg-teal-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  {error ? t.cubaSemula : t.readLabel}
                </button>
              )
            )}

            <div className="pt-1 text-center">
              <button
                id="scan-manual"
                type="button"
                disabled={stage === "reading" || preparing}
                onClick={startManual}
                className="w-full rounded-xl border-2 border-teal-800 bg-white px-6 py-3 text-base font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.2)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                <Pencil
                  className="inline h-5 w-5"
                  strokeWidth={2.5}
                  aria-hidden
                />{" "}
                {t.isiManual}
              </button>
              <button
                type="button"
                onClick={loadSample}
                disabled={stage === "reading" || preparing || sampleBusy}
                className="relative mt-2 flex min-h-[44px] w-full items-center justify-center px-4 text-base font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-900 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {sampleBusy ? t.menyediakanGambar : t.cubaContoh}
              </button>
            </div>
          </div>
        ) : (
          extraction && (
            <div className="mt-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 xl:gap-8">
              <div className="mb-6 lg:mb-0">
                {/* Same label style/spacing as the form column so the two
                    columns' labels and boxes start at the same level. */}
                <h2 className="font-display text-lg font-bold text-teal-900">
                  {t.photoTitle}
                </h2>
                {photoCard}
              </div>

              <div className="space-y-6">
                {pesakitInput("nama2")}

                <RekodEditor
                  extraction={extraction}
                  onChange={(next) => {
                    setExtraction(next);
                    setError(null);
                  }}
                  acked={acked}
                  onAckChange={(key, value) => {
                    setAcked((prev) => ({ ...prev, [key]: value }));
                    setError(null);
                  }}
                  aiIds={aiIds ?? undefined}
                  hasPhoto={!!image}
                  disabled={busy}
                  title={t.scanReviewTitle}
                />

                {error && (
                  <p
                    role="alert"
                    className="rounded-lg border-2 border-red-400 bg-red-50 p-3 text-base text-red-800"
                  >
                    {error}
                  </p>
                )}
                {saveError && (
                  <p
                    role="status"
                    className="rounded-lg border-2 border-amber-600 bg-amber-50 p-3 text-base text-amber-900"
                  >
                    {saveError === "analyze"
                      ? t.analyzeFailedRetry
                      : saveError === "create"
                        ? t.createFailedRetry
                        : t.saveFailedRetry}
                  </p>
                )}
                {busy && (
                  <p
                    role="status"
                    aria-live="polite"
                    className="text-base font-semibold text-teal-800"
                  >
                    {stage === "analyzing"
                      ? t.generating
                      : stage === "creating"
                        ? t.creatingRecord
                        : t.savingRecord}
                  </p>
                )}
                {appointmentOnly && (
                  <p className="text-base text-gray-700">
                    {t.appointmentOnlyActionHint}
                  </p>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={confirmAndGenerate}
                  className="w-full rounded-xl border-2 border-teal-800 bg-teal-700 px-6 py-4 text-base font-semibold text-white shadow-[3px_3px_0_0_rgba(19,78,74,0.4)] transition-transform hover:bg-teal-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  {stage === "analyzing"
                    ? t.generating
                    : stage === "creating"
                      ? t.creatingRecord
                      : stage === "saving"
                        ? t.savingRecord
                        : saveError
                          ? saveError === "analyze"
                            ? t.retryGenerate
                            : t.retrySave
                          : appointmentOnly
                            ? t.saveAppointmentOnly
                            : t.confirm}
                </button>

                <button
                  id="scan-start-over"
                  type="button"
                  onClick={requestReset}
                  disabled={busy}
                  className="min-h-[44px] w-full rounded-xl border-2 border-red-800 bg-white px-5 py-3 text-base font-semibold text-red-800 hover:bg-red-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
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

      <ConfirmDialog
        open={confirmRemovePhoto}
        title={t.buangFoto}
        body={t.buangFotoBody}
        confirmLabel={t.yaBuang}
        cancelLabel={t.kekal}
        onConfirm={() => {
          setConfirmRemovePhoto(false);
          removePhoto();
        }}
        onCancel={() => setConfirmRemovePhoto(false)}
      />
    </div>
  );
}

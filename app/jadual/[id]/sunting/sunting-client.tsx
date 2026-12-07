"use client";

// UbatKu — edit a saved record: medicine items + appointment via the shared
// RekodEditor, then regenerate the schedule (/api/analyze) and PATCH.
// Phase 1: the same completeness/acknowledgement gate and first-problem focus
// as the scan flow. Phase 6: unsaved edits are visible, explicit exits are
// guarded, and a failed load offers retry + a route back to saved records.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { Pencil } from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { RekodEditor } from "@/components/rekod-editor";
import { apiErrorText } from "@/lib/i18n";
import {
  firstReviewProblem,
  focusReviewProblem,
  reviewStatus,
} from "@/lib/review";
import type { ExtractionResult, Rekod } from "@/shared/types";

type LoadError = "expired" | "notfound" | "failed" | null;

export function SuntingClient({
  id,
  userName,
}: {
  id: string;
  userName: string | null;
}) {
  const router = useRouter();
  const { t } = useLang();
  const [rekod, setRekod] = useState<Rekod | null>(null);
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [acked, setAcked] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<LoadError>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [baseline, setBaseline] = useState("");
  const saveRef = useRef(false);
  const loadedIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);

  const dirty = extraction != null && JSON.stringify(extraction) !== baseline;

  // Keep the latest dirty value available to the reveal effect without
  // re-running a fetch on every keystroke.
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  const load = useCallback(async () => {
    setLoadError(null);
    setError(null);
    try {
      const r = await fetch(`/api/rekod/${id}`);
      if (r.status === 401) {
        setLoadError("expired");
        return;
      }
      if (r.status === 404) {
        setLoadError("notfound");
        return;
      }
      if (!r.ok) throw new Error("load-failed");
      const data = (await r.json()) as Rekod;
      setRekod(data);
      setExtraction(data.extraction);
      setAcked({});
      setBaseline(JSON.stringify(data.extraction));
    } catch {
      setLoadError("failed");
    }
  }, [id]);

  useEffect(() => {
    // Fetch once per record id. Activity re-runs effects on reveal: preserve a
    // genuinely dirty edit, but refresh a clean editor so changes made on the
    // detail page (for example a new appointment) are not overwritten by a
    // later stale PATCH.
    if (loadedIdRef.current === id && dirtyRef.current) return;
    loadedIdRef.current = id;
    load();
  }, [id, load]);

  // Reload/close is the only exit the browser lets us intercept reliably.
  // Soft navigation and browser Back are reported as a known limitation;
  // Activity preserves this page's state on ordinary tab navigation.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const requestExit = () => {
    if (saving) return;
    if (dirty) {
      setConfirmLeave(true);
      return;
    }
    router.push(`/jadual/${id}`);
  };

  const discardAndLeave = () => {
    if (!rekod) return;
    // Drop the local dirty copy before leaving. If Activity reuses this route,
    // the clean reveal refresh also fetches the server copy.
    setConfirmLeave(false);
    setExtraction(rekod.extraction);
    setAcked({});
    setBaseline(JSON.stringify(rekod.extraction));
    router.push(`/jadual/${id}`);
  };

  const saveAndRegenerate = async () => {
    if (!extraction || saveRef.current) return;
    // FE-03 gate: regeneration also requires deliberate review of every
    // medicine (name/dose/frequency) — same rule as the scan flow.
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
      focusReviewProblem(firstReviewProblem(extraction, acked));
      return;
    }
    saveRef.current = true;
    setSaving(true);
    setError(null);
    try {
      // FE-07: analyze uses the RECORD's content language, not the current
      // UI language — an edit must not silently rewrite stored clinical
      // content into another language.
      const analyzeRes = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ extraction, lang: rekod?.lang ?? "bm" }),
      });
      const analyzeData = await analyzeRes.json();
      if (!analyzeRes.ok) {
        setError(apiErrorText(t, analyzeData?.error?.code));
        setSaving(false);
        return;
      }

      const saved = await fetch(`/api/rekod/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          extraction: analyzeData.extraction ?? extraction,
          jadual: analyzeData,
        }),
      });
      if (!saved.ok) {
        const body = await saved.json().catch(() => null);
        throw new Error(
          body?.error?.code ? `api:${body.error.code}` : "save-failed",
        );
      }
      const savedRekod = (await saved.json()) as Rekod;

      // Leave the preserved page in a clean, non-busy state: Activity keeps
      // this component alive, so a stale `saving` flag would revive a disabled
      // form when the user comes back.
      setRekod(savedRekod);
      setExtraction(savedRekod.extraction);
      setAcked({});
      setBaseline(JSON.stringify(savedRekod.extraction));
      setSaving(false);
      // Let the clean state commit before navigation; Activity must not
      // snapshot the page while `saving` is still true.
      window.setTimeout(() => router.push(`/jadual/${id}`), 0);
    } catch (e) {
      setError(
        e instanceof Error && e.message.startsWith("api:")
          ? apiErrorText(t, e.message.slice(4))
          : e instanceof Error && e.message === "save-failed"
            ? t.failed
            : t.masalahRangkaian,
      );
      setSaving(false);
    } finally {
      saveRef.current = false;
    }
  };

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-teal-50 p-6">
        <div className="w-full max-w-lg rounded-xl border-2 border-red-400 bg-red-50 p-5">
          <p role="alert" className="text-lg text-red-800">
            {loadError === "expired"
              ? t.sessionTamat
              : loadError === "notfound"
                ? t.recordNotFound
                : t.muatGagal}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {loadError === "expired" ? (
              <button
                type="button"
                onClick={() => signOut({ redirectTo: "/?mode=login" })}
                className="min-h-[44px] rounded-xl border-2 border-teal-800 bg-teal-700 px-5 py-3 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.logMasukSemula}
              </button>
            ) : (
              <button
                type="button"
                onClick={load}
                className="min-h-[44px] rounded-xl border-2 border-teal-800 bg-teal-700 px-5 py-3 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.cubaLagi}
              </button>
            )}
            <Link
              href="/"
              className="min-h-[44px] rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              {t.backToRecords}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!rekod || !extraction) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-teal-50">
        <p role="status" aria-live="polite" className="text-lg text-teal-800">
          {t.loadingJadual}
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col pb-[calc(6rem_+_env(safe-area-inset-bottom))]">
      <header className="flex flex-wrap items-center justify-between gap-y-2 border-b-2 border-teal-900/15 bg-white/80 backdrop-blur px-5 py-3">
        <button
          id="sunting-back"
          type="button"
          onClick={requestExit}
          disabled={saving}
          className="min-h-[44px] px-2 text-sm font-semibold text-teal-800 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
        >
          ← {t.jadualTitle}
        </button>
        <div className="flex items-center gap-3">
          {userName && (
            <span className="hidden text-sm text-gray-600 sm:inline">
              {userName}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if (dirty && !window.confirm(t.discardEdits)) return;
              signOut({ redirectTo: "/" });
            }}
            className="min-h-[44px] px-2 text-sm font-medium text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            {t.logout}
          </button>
          <LangToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-6">
        <h1 className="font-display flex items-center gap-3 text-2xl font-bold text-teal-900">
          <Pencil
            className="h-7 w-7 text-teal-700"
            strokeWidth={2.5}
            aria-hidden
          />{" "}
          {t.suntingTitle} — {rekod.nama}
        </h1>
        {dirty && (
          <p
            role="status"
            className="mt-3 inline-flex rounded-full border-2 border-amber-600 bg-amber-50 px-3 py-1 text-base font-semibold text-amber-900"
          >
            {t.dirtyBadge}
          </p>
        )}

        {confirmLeave && (
          <div
            role="group"
            aria-label={t.discardEdits}
            className="mt-4 rounded-xl border-2 border-amber-700 bg-amber-50 p-4"
          >
            <p className="text-base font-semibold text-amber-900">
              {t.discardEdits}
            </p>
            <p className="mt-1 text-base text-amber-900">
              {t.discardEditsBody}
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={discardAndLeave}
                className="min-h-[44px] rounded-xl border-2 border-amber-800 bg-amber-400 px-5 py-3 text-base font-semibold text-amber-950 hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
              >
                {t.discardAndLeave}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  setConfirmLeave(false);
                  requestAnimationFrame(() =>
                    document.getElementById("sunting-back")?.focus(),
                  );
                }}
                className="min-h-[44px] rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
              >
                {t.kembaliEdit}
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 space-y-6">
          <RekodEditor
            extraction={extraction}
            onChange={(next) => {
              setExtraction(next);
              if (error) setError(null);
            }}
            acked={acked}
            onAckChange={(key, value) => {
              setAcked((prev) => ({ ...prev, [key]: value }));
              setError(null);
            }}
            disabled={saving}
          />

          {error && (
            <p
              role="alert"
              className="rounded-lg border-2 border-red-400 bg-red-50 p-3 text-base text-red-800"
            >
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={saveAndRegenerate}
            className="w-full rounded-xl border-2 border-teal-800 bg-teal-700 px-6 py-4 text-lg font-semibold text-white shadow-[3px_3px_0_0_rgba(19,78,74,0.4)] transition-transform hover:bg-teal-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            {saving ? t.generating : t.simpanJana}
          </button>
        </div>
      </main>
    </div>
  );
}

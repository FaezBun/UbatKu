"use client";

// UbatKu — edit a saved record: medicine items + appointment via the shared
// RekodEditor, then regenerate the schedule (/api/analyze) and PATCH.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { Pencil } from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { RekodEditor } from "@/components/rekod-editor";
import { apiErrorText } from "@/lib/i18n";
import { reviewStatus } from "@/lib/review";
import type { ExtractionResult, Rekod } from "@/shared/types";

export function SuntingClient({
  id,
  userName,
}: {
  id: string;
  userName: string | null;
}) {
  const router = useRouter();
  const { lang, t } = useLang();
  const [rekod, setRekod] = useState<Rekod | null>(null);
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [acked, setAcked] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveRef = useRef(false);

  useEffect(() => {
    fetch(`/api/rekod/${id}`)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json())?.error?.code ?? "INTERNAL");
        return r.json();
      })
      .then((data: Rekod) => {
        setRekod(data);
        setExtraction(data.extraction);
      })
      .catch((e) =>
        setError(
          e instanceof Error && e.message !== "INTERNAL"
            ? apiErrorText(t, e.message)
            : t.failed,
        ),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const saveAndRegenerate = async () => {
    if (!extraction || saveRef.current) return;
    // FE-03 gate: regeneration also requires deliberate review of every
    // medicine (name/dose/frequency) — same rule as the scan flow.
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
      if (!saved.ok) throw new Error("save-failed");

      router.push(`/jadual/${id}`);
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error && e.message === "save-failed"
          ? t.failed
          : t.masalahRangkaian,
      );
      setSaving(false);
    } finally {
      saveRef.current = false;
    }
  };

  if (error && !rekod) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-teal-50 p-6">
        <p
          role="alert"
          className="rounded-xl border-2 border-red-400 bg-red-50 p-4 text-lg text-red-800"
        >
          {error}
        </p>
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
    <div className="flex min-h-screen flex-col pb-20">
      <header className="flex flex-wrap items-center justify-between gap-y-2 border-b-2 border-teal-900/15 bg-white/80 backdrop-blur px-5 py-3">
        <button
          type="button"
          onClick={() => router.push(`/jadual/${id}`)}
          className="min-h-[44px] px-2 text-sm font-semibold text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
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
            onClick={() => signOut({ redirectTo: "/" })}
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

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border-2 border-red-400 bg-red-50 p-3 text-base text-red-800"
          >
            {error}
          </p>
        )}

        <div className="mt-6 space-y-6">
          <RekodEditor
            extraction={extraction}
            onChange={setExtraction}
            acked={acked}
            onAckChange={(key, value) =>
              setAcked((prev) => ({ ...prev, [key]: value }))
            }
            disabled={saving}
          />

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

"use client";

// UbatKu — daily schedule view + exports (.ics, WhatsApp, print) + record delete.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import {
  Calendar,
  CircleCheck,
  MessageCircle,
  Pill,
  Pencil,
  Printer,
  Trash2,
  X,
} from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { TemujanjiForm } from "@/components/temujanji-form";
import { formatTarikh } from "@/lib/format";
import { buildWhatsAppText } from "@/lib/whatsapp";
import type { Rekod } from "@/shared/types";

export function JadualClient({
  id,
  userName,
}: {
  id: string;
  userName: string | null;
}) {
  const router = useRouter();
  const { lang, t } = useLang();
  const [rekod, setRekod] = useState<Rekod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showTemujanji, setShowTemujanji] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/rekod/${id}`);
      if (!r.ok) throw new Error((await r.json())?.error?.message ?? t.failed);
      setRekod((await r.json()) as Rekod);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const deleteRekod = async () => {
    if (!rekod) return;
    if (
      !window.confirm(
        lang === "bm"
          ? `Padam rekod ${rekod.nama}?`
          : `Delete record ${rekod.nama}?`,
      )
    )
      return;
    await fetch(`/api/rekod/${id}`, { method: "DELETE" });
    router.push("/");
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-teal-50 p-6">
        <div className="rounded-xl border-2 border-red-400 bg-red-50 p-4 text-red-800">
          {error}
        </div>
      </div>
    );
  }

  if (!rekod) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-teal-50">
        <p className="text-teal-800">…</p>
      </div>
    );
  }

  const waText = encodeURIComponent(buildWhatsAppText(rekod, lang));

  // Remove one time-of-day slot (e.g. doctor stopped the night dose).
  const deleteSlot = async (index: number) => {
    if (!window.confirm(t.buangSlot)) return;
    const jadualBaru = {
      ...rekod.jadual,
      jadualHarian: rekod.jadual.jadualHarian.filter((_, i) => i !== index),
    };
    const res = await fetch(`/api/rekod/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        extraction: rekod.extraction,
        jadual: jadualBaru,
      }),
    });
    if (res.ok) load();
  };

  return (
    <div className="flex min-h-screen flex-col pb-20">
      <header className="flex items-center justify-between border-b-2 border-teal-900/15 bg-white/80 backdrop-blur px-5 py-3 print:hidden">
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

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-6">
        <h1 className="font-display flex items-center gap-3 text-2xl font-bold text-teal-900 sm:text-3xl">
          <Pill
            className="h-8 w-8 text-teal-700"
            strokeWidth={2.5}
            aria-hidden
          />{" "}
          {rekod.nama}
        </h1>
        <p className="mt-1 text-base text-gray-600">{t.jadualTitle}</p>

        {rekod.jadual.jadualHarian.length === 0 ? (
          <p className="mt-6 rounded-xl border-2 border-teal-900/80 bg-white p-4 text-teal-900 shadow-[4px_4px_0_0_rgba(19,78,74,0.12)]">
            {lang === "bm"
              ? "Jadual belum dijana."
              : "Schedule not generated yet."}
          </p>
        ) : (
          <ol className="mt-6 space-y-4">
            {rekod.jadual.jadualHarian.map((slot, i) => (
              <li
                key={i}
                className="rounded-2xl border-2 border-teal-900/80 bg-white p-5 shadow-[4px_4px_0_0_rgba(19,78,74,0.12)]"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-display text-xl font-bold text-teal-900">
                    {slot.slot}
                  </h2>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-sm text-gray-500">
                      {slot.waktuCadangan}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteSlot(i)}
                      title={t.buangSlot}
                      aria-label={t.buangSlot}
                      className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-red-400 text-red-600 hover:bg-red-50 print:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                    >
                      <X className="h-5 w-5" strokeWidth={2.5} aria-hidden />
                    </button>
                  </div>
                </div>
                <ul className="mt-3 space-y-2">
                  {slot.ubat.map((u) => (
                    <li
                      key={u.id}
                      className="rounded-lg border-2 border-teal-800/20 bg-teal-50 px-4 py-3"
                    >
                      <p className="text-lg font-semibold text-teal-900">
                        {u.namaLabel}{" "}
                        <span className="tabular-nums text-gray-600">
                          · {u.dos}
                        </span>
                      </p>
                      {u.warnaBentuk && (
                        <p className="text-sm text-gray-600">{u.warnaBentuk}</p>
                      )}
                      {rekod.jadual.teranganUbat[u.id]?.fungsiMudah && (
                        <p className="mt-1 text-base leading-relaxed text-gray-700">
                          {rekod.jadual.teranganUbat[u.id].fungsiMudah}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 flex items-start gap-2 text-lg leading-relaxed text-teal-900">
                  <CircleCheck
                    className="mt-1 h-6 w-6 shrink-0 text-teal-700"
                    strokeWidth={2.5}
                    aria-hidden
                  />
                  <span>{slot.peringatan}</span>
                </p>
              </li>
            ))}
          </ol>
        )}

        {rekod.extraction.temujanji?.tarikh && (
          <section className="mt-6 rounded-2xl border-2 border-teal-900/80 bg-white p-5 shadow-[4px_4px_0_0_rgba(19,78,74,0.12)]">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold text-teal-900">
              <Calendar
                className="h-6 w-6 text-teal-700"
                strokeWidth={2.5}
                aria-hidden
              />{" "}
              {t.appointment}
            </h2>
            <p className="tabular-nums mt-2 text-lg text-gray-800">
              {formatTarikh(rekod.extraction.temujanji.tarikh)}
              {rekod.extraction.temujanji.masa
                ? ` · ${rekod.extraction.temujanji.masa}`
                : ""}
            </p>
            {rekod.extraction.temujanji.klinik && (
              <p className="text-sm text-gray-600">
                {rekod.extraction.temujanji.klinik}
              </p>
            )}
            {rekod.extraction.temujanji.doktor && (
              <p className="text-sm text-gray-600">
                {rekod.extraction.temujanji.doktor}
              </p>
            )}
            {rekod.extraction.temujanji.nota && (
              <p className="text-sm text-gray-500">
                {rekod.extraction.temujanji.nota}
              </p>
            )}
          </section>
        )}

        <div className="mt-6 flex flex-wrap gap-3 print:hidden">
          <Link
            href={`/jadual/${id}/sunting`}
            className="rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.2)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <Pencil className="inline h-5 w-5" strokeWidth={2.5} aria-hidden />{" "}
            <Pencil
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.suntingBtn}
          </Link>
          <button
            type="button"
            onClick={() => setShowTemujanji(true)}
            className="rounded-xl border-2 border-amber-700 bg-amber-400 px-5 py-3 text-base font-semibold text-amber-950 shadow-[3px_3px_0_0_rgba(120,53,15,0.35)] transition-transform hover:bg-amber-300 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
          >
            <Calendar
              className="inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            <Calendar
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.temujanjiBtn}
          </button>
          <a
            href={`https://wa.me/?text=${waText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl border-2 border-green-800 bg-green-600 px-5 py-3 text-base font-semibold text-white shadow-[3px_3px_0_0_rgba(22,101,52,0.4)] transition-transform hover:bg-green-700 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-900"
          >
            <MessageCircle
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.exportWa}
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 shadow-[3px_3px_0_0_rgba(19,78,74,0.2)] transition-transform hover:bg-teal-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            <Printer
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.print}
          </button>
          <button
            type="button"
            onClick={deleteRekod}
            className="rounded-xl border-2 border-red-800/80 bg-white px-5 py-3 text-base font-semibold text-red-700 shadow-[3px_3px_0_0_rgba(153,27,27,0.25)] transition-transform hover:bg-red-50 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
          >
            <Trash2
              className="mr-1 inline h-5 w-5"
              strokeWidth={2.5}
              aria-hidden
            />{" "}
            {t.delete}
          </button>
        </div>
      </main>

      <footer className="px-5 pb-6">
        <p className="mx-auto max-w-2xl text-center text-sm leading-relaxed text-gray-500">
          {rekod.jadual.disclaimer || t.disclaimer}
        </p>
      </footer>

      {showTemujanji && (
        <TemujanjiForm
          rekod={rekod}
          onDone={() => {
            setShowTemujanji(false);
            load();
          }}
        />
      )}
    </div>
  );
}

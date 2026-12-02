"use client";

// UbatKu — daily schedule view + exports (.ics, WhatsApp, print) + record delete.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { NavBar } from "@/components/nav-bar";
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
        <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-800">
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
    <div className="flex min-h-screen flex-col bg-teal-50 pb-20">
      <header className="flex items-center justify-between border-b border-teal-200 bg-white px-5 py-3 print:hidden">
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
        <h1 className="font-display text-2xl font-bold text-teal-900 sm:text-3xl">
          💊 {rekod.nama}
        </h1>
        <p className="mt-1 text-base text-gray-600">{t.jadualTitle}</p>

        {rekod.jadual.jadualHarian.length === 0 ? (
          <p className="mt-6 rounded-xl border border-teal-200 bg-white p-4 text-teal-900">
            {lang === "bm"
              ? "Jadual belum dijana."
              : "Schedule not generated yet."}
          </p>
        ) : (
          <ol className="mt-6 space-y-4">
            {rekod.jadual.jadualHarian.map((slot, i) => (
              <li
                key={i}
                className="rounded-2xl border border-teal-200 bg-white p-5"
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
                      className="rounded-full border border-red-200 px-2 py-0.5 text-xs font-semibold text-red-600 hover:bg-red-50 print:hidden"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <ul className="mt-3 space-y-2">
                  {slot.ubat.map((u) => (
                    <li key={u.id} className="rounded-lg bg-teal-50 px-4 py-3">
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
                <p className="mt-3 text-lg leading-relaxed text-teal-900">
                  ✅ {slot.peringatan}
                </p>
              </li>
            ))}
          </ol>
        )}

        {rekod.extraction.temujanji?.tarikh && (
          <section className="mt-6 rounded-2xl border border-teal-200 bg-white p-5">
            <h2 className="font-display text-lg font-bold text-teal-900">
              📅 {t.appointment}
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
            className="rounded-xl border border-teal-400 bg-white px-5 py-3 text-base font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            {t.suntingBtn}
          </Link>
          <button
            type="button"
            onClick={() => setShowTemujanji(true)}
            className="rounded-xl bg-amber-500 px-5 py-3 text-base font-semibold text-white hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            {t.temujanjiBtn}
          </button>
          <a
            href={`https://wa.me/?text=${waText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl bg-green-600 px-5 py-3 text-base font-semibold text-white hover:bg-green-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            💬 {t.exportWa}
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-xl border border-teal-400 bg-white px-5 py-3 text-base font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            🖨️ {t.print}
          </button>
          <button
            type="button"
            onClick={deleteRekod}
            className="rounded-xl border border-red-300 bg-white px-5 py-3 text-base font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            🗑️ {t.delete}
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

      <NavBar />
    </div>
  );
}

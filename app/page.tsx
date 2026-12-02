"use client";

// UbatKu — home: saved records list + scan CTA (simple version, session-aware).
import Link from "next/link";
import { useSession } from "next-auth/react";
import { signOut } from "next-auth/react";
import { useEffect, useState } from "react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { NavBar } from "@/components/nav-bar";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import { formatTarikh } from "@/lib/format";
import type { Rekod } from "@/shared/types";

export default function Home() {
  const { t } = useLang();
  const { data: session, status } = useSession();
  const [rekods, setRekods] = useState<Rekod[] | null>(null);

  const loggedIn = status === "authenticated" && Boolean(session?.user);

  useEffect(() => {
    if (!loggedIn) {
      setRekods([]);
      return;
    }
    fetch("/api/rekod")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setRekods(Array.isArray(data) ? data : []))
      .catch(() => setRekods([]));
  }, [loggedIn]);

  return (
    <div className="flex min-h-screen flex-col bg-teal-50 pb-20">
      <header className="flex items-center justify-between border-b border-teal-200 bg-white px-5 py-3 print:hidden">
        <div className="flex items-center gap-2">
          <span className="text-2xl">💊</span>
          <span className="text-lg font-bold text-teal-900">UbatKu</span>
        </div>
        <div className="flex items-center gap-3">
          {loggedIn ? (
            <>
              <span className="hidden text-sm text-gray-600 sm:inline">
                {session?.user?.name ?? session?.user?.email}
              </span>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/" })}
                className="text-sm font-medium text-red-700"
              >
                {t.logout}
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="text-sm font-semibold text-teal-700 hover:underline"
            >
              {t.loginTitle}
            </Link>
          )}
          <LangToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-8">
        {loggedIn ? (
          <>
            <h1 className="font-display text-2xl font-bold text-teal-900 sm:text-3xl">
              {t.tagline}
            </h1>

            <Link
              href="/scan"
              className="mt-6 block rounded-2xl bg-teal-600 px-6 py-5 text-center text-lg font-semibold text-white shadow hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              📷 {t.scanCta}
            </Link>

            <section className="mt-10">
              <h2 className="font-display text-xl font-semibold text-teal-900">
                {t.recordsTitle}
              </h2>
              {rekods === null ? (
                <p className="mt-3 text-teal-800">…</p>
              ) : rekods.length === 0 ? (
                <p className="mt-3 text-teal-800">{t.empty}</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {rekods.map((r) => (
                    <li key={r.id}>
                      <Link
                        href={`/jadual/${r.id}`}
                        className="block rounded-xl border border-teal-200 bg-white p-4 hover:border-teal-400"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-base font-semibold text-teal-900">
                            {r.nama}
                          </span>
                          <span className="text-xs text-gray-500">
                            {new Date(r.updatedAt).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-gray-600">
                          {r.extraction.items.length} {t.medicine.toLowerCase()}{" "}
                          · {r.jadual.jadualHarian.length}{" "}
                          {t.timing.toLowerCase()}
                          {r.extraction.temujanji
                            ? ` · ${t.appointment}: ${formatTarikh(r.extraction.temujanji.tarikh)}`
                            : ""}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : (
          <div className="relative mt-4">
            {/* Soft backdrop shapes (app palette) for the glass to refract. */}
            <div
              aria-hidden
              className="pointer-events-none absolute -inset-8 sm:-inset-12"
            >
              <div className="absolute left-[-8%] top-[-4%] h-44 w-44 rounded-full bg-teal-300/70 blur-2xl" />
              <div className="absolute right-[-10%] top-[12%] h-36 w-36 rounded-full bg-amber-300/60 blur-2xl" />
              <div className="absolute bottom-[-12%] left-[32%] h-40 w-52 rounded-full bg-teal-200/60 blur-2xl" />
            </div>

            <LiquidGlass radius={28} contentClassName="p-6 sm:p-8">
              <h1 className="font-display text-2xl font-bold text-teal-900 sm:text-3xl">
                {t.tagline}
              </h1>
              <p className="text-lg leading-relaxed text-teal-900">
                {t.loginRequired}
              </p>
              <div className="flex gap-3">
                <Link
                  href="/login"
                  className="flex-1 rounded-xl bg-teal-600 px-6 py-4 text-center text-lg font-semibold text-white hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  {t.loginTitle}
                </Link>
                <Link
                  href="/signup"
                  className="flex-1 rounded-xl border border-teal-400 bg-white/90 px-6 py-4 text-center text-lg font-semibold text-teal-800 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  {t.signupTitle}
                </Link>
              </div>
              <p className="rounded-lg border border-teal-200 bg-white/90 p-3 text-center text-base text-gray-700">
                {t.demoHint}
              </p>
            </LiquidGlass>
          </div>
        )}
      </main>

      <footer className="px-5 pb-6">
        <p className="mx-auto max-w-2xl text-center text-sm leading-relaxed text-gray-500">
          {t.disclaimer}
        </p>
      </footer>

      <NavBar />
    </div>
  );
}

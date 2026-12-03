"use client";

// UbatKu — home: saved records list + scan CTA (session-aware).
// FE-09: explicit session/records state machine — the session check, the
// record fetch, and their failures are NEVER rendered as the login form or
// the empty state. Error ≠ empty (WCAG 4.1.3 status messages), 401 gets its
// own expired-session state, and a failed refresh keeps the old list.
// Logged-out visitors get the unified AuthPanel. Record summaries show the
// content language (Rekod.lang) and localized dates in <time> elements.
import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Pill } from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { AuthPanel } from "@/components/auth-panel";
import { formatTarikh } from "@/lib/format";
import type { Rekod } from "@/shared/types";

type RecordsState =
  | { kind: "loading" }
  | { kind: "empty" }
  | { kind: "success"; rekods: Rekod[] }
  | { kind: "error" }
  | { kind: "expired" };

export default function Home() {
  const { t } = useLang();
  const { data: session, status } = useSession();
  const [state, setState] = useState<RecordsState>({ kind: "loading" });
  const [refreshFailed, setRefreshFailed] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const loggedIn = status === "authenticated" && Boolean(session?.user);

  const load = useCallback((keepOld: boolean) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRefreshFailed(false);
    setState((prev) =>
      // A refresh after a successful load keeps the old list visible.
      keepOld && prev.kind === "success" ? prev : { kind: "loading" },
    );
    fetch("/api/rekod", { signal: controller.signal })
      .then(async (r) => {
        if (r.status === 401) throw new Error("expired");
        if (!r.ok) throw new Error("http");
        const data = (await r.json()) as Rekod[];
        const list = Array.isArray(data) ? data : [];
        setState(
          list.length === 0
            ? { kind: "empty" }
            : { kind: "success", rekods: list },
        );
      })
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        if (e instanceof Error && e.message === "expired") {
          setState({ kind: "expired" });
          return;
        }
        setState((prev) => {
          // Refresh failure with data on screen: keep the list, flag it.
          if (keepOld && prev.kind === "success") {
            return prev;
          }
          return { kind: "error" };
        });
        if (keepOld && state.kind === "success") setRefreshFailed(true);
      });
  }, []);

  // Start the fetch when the authenticated USER is known (not merely
  // loggedIn) so a login/user switch never flashes the empty state; abort
  // in-flight requests on logout/user change.
  const userKey = session?.user?.id ?? session?.user?.email ?? null;
  useEffect(() => {
    if (!loggedIn || !userKey) {
      abortRef.current?.abort();
      setState({ kind: "loading" });
      return;
    }
    load(false);
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, userKey]);

  const records = state.kind === "success" ? state.rekods : null;

  return (
    <div
      className={`relative isolate flex min-h-screen flex-col ${
        loggedIn
          ? "pb-20"
          : "bg-[#dcf7ea] bg-[url('/medical-pattern.jpg')] bg-cover bg-center bg-no-repeat"
      }`}
    >
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-y-2 border-b-2 border-teal-900/15 bg-white/80 backdrop-blur px-5 py-3 print:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Pill
            className="h-7 w-7 text-teal-700"
            strokeWidth={2.5}
            aria-hidden
          />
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
                onClick={() => signOut({ redirectTo: "/" })}
                className="min-h-[44px] px-2 text-sm font-medium text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
              >
                {t.logout}
              </button>
            </>
          ) : null}
          <LangToggle />
        </div>
      </header>

      <main
        className={`relative z-10 mx-auto w-full max-w-2xl flex-1 px-5 py-8 ${
          !loggedIn ? "flex flex-col" : ""
        }`}
      >
        {status === "loading" ? (
          // Session check: never flash the login form while resolving.
          <div className="flex w-full flex-1 items-center justify-center">
            <p
              role="status"
              aria-live="polite"
              className="text-lg text-teal-800"
            >
              {t.semakSesi}
            </p>
          </div>
        ) : loggedIn ? (
          <>
            <h1 className="font-display text-2xl font-bold text-teal-900 sm:text-3xl">
              {t.tagline}
            </h1>

            <Link
              href="/scan"
              className="mt-6 block rounded-2xl bg-teal-700 px-6 py-5 text-center text-lg font-semibold text-white shadow hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              <Camera
                className="mr-2 inline h-6 w-6"
                strokeWidth={2.5}
                aria-hidden
              />{" "}
              {t.scanCta}
            </Link>

            {/* RULE-01: synthetic-data notice (demo copy only). */}
            <p className="mt-4 rounded-lg border-2 border-amber-500 bg-amber-50 p-3 text-base font-medium text-amber-900">
              {t.tiadaRekodAmaran}
            </p>

            <section className="mt-8">
              <h2 className="font-display text-xl font-semibold text-teal-900">
                {t.recordsTitle}
              </h2>
              {records && (
                <p className="mt-1 text-base text-gray-700">{t.recordsHint}</p>
              )}
              {refreshFailed && state.kind === "success" && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-amber-500 bg-amber-50 p-3">
                  <p role="status" className="text-base text-amber-900">
                    {t.kemasKiniGagal}
                  </p>
                  <button
                    type="button"
                    onClick={() => load(true)}
                    className="min-h-[44px] rounded-xl border-2 border-amber-800 bg-white px-4 py-2 text-base font-semibold text-amber-900 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
                  >
                    {t.cubaLagi}
                  </button>
                </div>
              )}
              {state.kind === "loading" && (
                <p
                  role="status"
                  aria-live="polite"
                  className="mt-3 text-lg text-teal-800"
                >
                  {t.loadingRekod}
                </p>
              )}
              {state.kind === "error" && (
                <div className="mt-3 rounded-xl border-2 border-red-400 bg-red-50 p-4">
                  <p role="alert" className="text-lg text-red-800">
                    {t.muatRekodGagal}
                  </p>
                  <button
                    type="button"
                    onClick={() => load(false)}
                    className="mt-3 min-h-[44px] rounded-xl border-2 border-teal-800 bg-white px-5 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                  >
                    {t.cubaLagi}
                  </button>
                </div>
              )}
              {state.kind === "expired" && (
                <div className="mt-3 rounded-xl border-2 border-amber-600 bg-amber-50 p-4">
                  <p role="alert" className="text-lg text-amber-900">
                    {t.sessionTamat}
                  </p>
                  <button
                    type="button"
                    onClick={() => signOut({ redirectTo: "/?mode=login" })}
                    className="mt-3 min-h-[44px] rounded-xl border-2 border-teal-800 bg-teal-700 px-5 py-3 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                  >
                    {t.logMasukSemula}
                  </button>
                </div>
              )}
              {state.kind === "empty" && (
                <p className="mt-3 text-lg text-teal-800">{t.empty}</p>
              )}
              {records && (
                <ul className="mt-3 space-y-3">
                  {records.map((r) => {
                    const contentLang =
                      r.lang === "en" ? t.bahasaEn : t.bahasaMs;
                    const appointmentOnly =
                      r.extraction.items.length === 0 &&
                      r.jadual.jadualHarian.length === 0 &&
                      Boolean(r.extraction.temujanji?.tarikh);
                    const future =
                      r.extraction.temujanji?.tarikh &&
                      r.extraction.temujanji.tarikh >=
                        new Date().toISOString().slice(0, 10);
                    return (
                      <li key={r.id}>
                        <Link
                          href={`/jadual/${r.id}`}
                          className="block rounded-xl border border-teal-200 bg-white p-4 hover:border-teal-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                        >
                          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                            <span className="min-w-0 break-words text-base font-semibold text-teal-900">
                              {r.nama}
                            </span>
                            <span className="flex min-w-0 items-center gap-2">
                              <span
                                role="img"
                                aria-label={contentLang}
                                className="rounded-full border-2 border-teal-700 px-2 py-0.5 text-xs font-bold text-teal-800"
                              >
                                {r.lang.toUpperCase()}
                              </span>
                              <time
                                dateTime={r.updatedAt}
                                className="tabular-nums text-sm text-gray-600"
                              >
                                {formatTarikh(r.updatedAt.slice(0, 10))}
                              </time>
                            </span>
                          </div>
                          <p className="mt-1 text-sm text-gray-600">
                            {appointmentOnly ? (
                              t.appointmentOnlyNote
                            ) : (
                              <>
                                {r.extraction.items.length}{" "}
                                {r.extraction.items.length === 1
                                  ? t.ubatJenisSatu
                                  : t.ubatJenis}{" "}
                                · {r.jadual.jadualHarian.length}{" "}
                                {r.jadual.jadualHarian.length === 1
                                  ? t.waktuSatu
                                  : t.waktuLabel}
                              </>
                            )}
                            {r.extraction.temujanji
                              ? ` · ${future ? t.appointment : t.temuLabel}: ${formatTarikh(r.extraction.temujanji.tarikh)}`
                              : ""}
                          </p>
                          <span className="mt-3 inline-flex items-center gap-1 text-base font-semibold text-teal-800">
                            {t.viewSchedule} <span aria-hidden>→</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
              {records && (
                <p role="status" className="sr-only tabular-nums">
                  {records.length} {t.rekodDimuat}
                </p>
              )}
            </section>
          </>
        ) : (
          // Spacious auth form (per the reference layout): one narrow
          // centred column, vertically centred, scrolls on short screens.
          <div className="flex w-full flex-1 flex-col justify-center">
            <AuthPanel />
          </div>
        )}
      </main>

      <footer className="relative z-10 px-5 pb-6">
        <p className="mx-auto max-w-2xl text-center text-sm leading-relaxed text-gray-700">
          {t.disclaimer}
        </p>
      </footer>
    </div>
  );
}

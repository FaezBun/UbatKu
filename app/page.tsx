"use client";

// UbatKu — home: saved records list (session-aware).
// FE-09: explicit session/records state machine — the session check, the
// record fetch, and their failures are NEVER rendered as the login form or
// the empty state. Error ≠ empty (WCAG 4.1.3 status messages), 401 gets its
// own expired-session state. Logged-out visitors get the unified AuthPanel. Record summaries show the
// content language (Rekod.lang) and localized dates in <time> elements.
import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Pill } from "lucide-react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { AuthPanel } from "@/components/auth-panel";
import { HomeTips } from "@/components/home-tips";
import { formatTarikh } from "@/lib/format";
import type { Rekod } from "@/shared/types";

const TIP_STORAGE_KEY = "ubatku:home-tip";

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
  const abortRef = useRef<AbortController | null>(null);
  const [tipIndex, setTipIndex] = useState(0);
  const tipTouchedRef = useRef(false);
  const [tipsOpen, setTipsOpen] = useState(false);
  const tipsToggleRef = useRef<HTMLButtonElement>(null);
  const tipsPanelRef = useRef<HTMLDivElement>(null);
  const recordsListRef = useRef<HTMLDivElement>(null);

  const loggedIn = status === "authenticated" && Boolean(session?.user);

  const load = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ kind: "loading" });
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
        setState({ kind: "error" });
      });
  }, []);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(TIP_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { index?: unknown; touched?: unknown };
      if (
        saved.touched === true &&
        typeof saved.index === "number" &&
        Number.isInteger(saved.index) &&
        saved.index >= 0 &&
        saved.index < 3
      ) {
        tipTouchedRef.current = true;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setTipIndex(saved.index);
      }
    } catch {
      // Storage unavailable: start with the state-based tip.
    }
  }, []);

  useEffect(() => {
    if (!tipsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (tipsPanelRef.current?.contains(target)) return;
      if (tipsToggleRef.current?.contains(target)) return;
      setTipsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setTipsOpen(false);
      requestAnimationFrame(() => tipsToggleRef.current?.focus());
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [tipsOpen]);

  const changeTip = (next: number) => {
    const safe = ((next % 3) + 3) % 3;
    tipTouchedRef.current = true;
    setTipIndex(safe);
    try {
      window.sessionStorage.setItem(
        TIP_STORAGE_KEY,
        JSON.stringify({ index: safe, touched: true }),
      );
    } catch {
      // Best-effort persistence only.
    }
  };

  const tipStart = state.kind === "empty" ? 1 : 0;
  const displayedTip = tipTouchedRef.current ? tipIndex : tipStart;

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
    load();
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, userKey]);

  const records = state.kind === "success" ? state.rekods : null;

  // Home-only scrollbar feedback (Utama): the thumb stays visible whenever
  // the container overflows; the track is transparent at rest and tinted
  // while scrolling, then cleared 600ms after the last scroll event. Styling
  // only — native scrolling, dragging, keyboard and touch are untouched.
  // The page class is removed on unmount so other routes keep native bars.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("home-scroll-page");
    let timer: number | undefined;
    const onScroll = () => {
      root.dataset.scrolling = "true";
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        delete root.dataset.scrolling;
      }, 600);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
      delete root.dataset.scrolling;
      root.classList.remove("home-scroll-page");
    };
  }, []);

  // Same feedback for the "Rekod Tersimpan" list's own scroll container.
  // Re-binds when the list mounts after a successful fetch.
  useEffect(() => {
    const el = recordsListRef.current;
    if (!el) return;
    let timer: number | undefined;
    const onScroll = () => {
      el.dataset.scrolling = "true";
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        delete el.dataset.scrolling;
      }, 600);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
      delete el.dataset.scrolling;
    };
  }, [records]);

  return (
    <div
      className={`relative isolate flex min-h-screen flex-col ${
        loggedIn
          ? "pb-[calc(6rem_+_env(safe-area-inset-bottom))]"
          : "bg-[#dcf7ea] bg-[url('/medical-pattern.jpg')] bg-cover bg-center bg-no-repeat"
      }`}
    >
      <header className="relative z-30 flex flex-wrap items-center justify-between gap-y-2 border-b-2 border-teal-900/15 bg-white/80 backdrop-blur px-5 py-3 print:hidden">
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
                onClick={() => {
                  setTipsOpen(false);
                  void signOut({ redirectTo: "/" });
                }}
                className="min-h-[44px] px-2 text-sm font-medium text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
              >
                {t.logout}
              </button>
            </>
          ) : null}
          <div className="relative flex flex-col items-end gap-1">
            <LangToggle />
          </div>
        </div>
      </header>

      {loggedIn && (
        <div className="relative z-20 flex justify-end px-5 pt-3 print:hidden">
          <div className="relative">
            <button
              ref={tipsToggleRef}
              id="home-tips-toggle"
              type="button"
              aria-label={tipsOpen ? t.tipsClose : t.tipsOpen}
              aria-expanded={tipsOpen}
              aria-controls="home-tips-panel"
              onClick={() => setTipsOpen((open) => !open)}
              className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border-2 border-teal-800 bg-white text-lg font-bold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              <span aria-hidden>?</span>
            </button>
            {tipsOpen && (
              <div
                ref={tipsPanelRef}
                id="home-tips-panel"
                className="absolute right-0 top-full z-50 mt-2 w-[min(92vw,34rem)]"
              >
                <HomeTips index={displayedTip} onChange={changeTip} />
              </div>
            )}
          </div>
        </div>
      )}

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
            <h1 className="font-display text-xl font-bold text-teal-900">
              {t.tagline}
            </h1>

            {/* RULE-01: synthetic-data notice (demo copy only). */}
            <p className="mt-4 rounded-lg border-2 border-amber-500 bg-amber-50 p-3 text-lg font-medium text-amber-900">
              {t.tiadaRekodAmaran}
            </p>

            <section className="mt-8">
              <h2 className="font-display text-lg font-bold text-teal-900">
                {t.recordsTitle}
              </h2>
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
                    onClick={() => load()}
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
                <div
                  ref={recordsListRef}
                  role="region"
                  aria-label={t.recordsTitle}
                  tabIndex={0}
                  className="home-scroll-list mt-3 md:max-h-[28rem] md:overflow-y-auto md:pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
                >
                  <ul className="space-y-3">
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
                                  className="rounded-full border-2 border-teal-700 px-2 py-0.5 text-sm font-bold text-teal-800"
                                >
                                  {r.lang.toUpperCase()}
                                </span>
                                <time
                                  dateTime={r.updatedAt}
                                  className="tabular-nums text-base text-gray-600"
                                >
                                  {formatTarikh(r.updatedAt.slice(0, 10))}
                                </time>
                              </span>
                            </div>
                            <div className="relative top-2 mt-1 flex items-center justify-between gap-3">
                              <p className="min-w-0 text-base text-gray-600">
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
                              <span className="flex shrink-0 items-center gap-1 text-base font-semibold text-teal-800">
                                {t.viewSchedule}
                                <ArrowRight
                                  className="h-6 w-6 shrink-0 text-teal-700"
                                  strokeWidth={2.5}
                                  aria-hidden
                                />
                              </span>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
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

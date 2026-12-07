"use client";

// UbatKu — tiny language provider (BM default, persisted in localStorage).
// FE-07: storage access is guarded (a denied quota/permission must not
// break the toggle), the document language attribute follows the UI
// language (WCAG 3.1.1 — screen-reader pronunciation), and the toggle's
// accessible name states the TARGET language.
import { createContext, useContext, useEffect, useState } from "react";
import { dict, type Dict, type Lang } from "@/lib/i18n";

const LangCtx = createContext<{
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Dict;
}>({ lang: "bm", setLang: () => {}, t: dict.bm });

// 'bm' is the internal code; the BCP 47 tag for Malay is 'ms'.
const bcp47 = (l: Lang) => (l === "bm" ? "ms" : "en");

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("bm");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("ubatku:lang");
      if (saved === "en" || saved === "bm") setLangState(saved);
    } catch {
      // storage unavailable — BM default stays
    }
  }, []);

  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      window.localStorage.setItem("ubatku:lang", l);
    } catch {
      // best-effort persistence only
    }
  };

  // Keep the document language in sync so assistive tech pronounces the
  // UI in the selected language (the html default is static BM).
  useEffect(() => {
    document.documentElement.lang = bcp47(lang);
  }, [lang]);

  return (
    <LangCtx.Provider value={{ lang, setLang, t: dict[lang] as Dict }}>
      {children}
    </LangCtx.Provider>
  );
}

export function useLang() {
  return useContext(LangCtx);
}

export function LangToggle() {
  const { lang, setLang, t } = useLang();
  const target = lang === "bm" ? "en" : "bm";
  return (
    <button
      type="button"
      onClick={() => setLang(target)}
      aria-label={lang === "bm" ? t.tukarKeEn : t.tukarKeBm}
      className="inline-flex min-h-[44px] items-center justify-center rounded-full border-2 border-teal-800 bg-white px-4 py-2 text-base font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
    >
      <span lang={target === "bm" ? "ms" : "en"}>{target.toUpperCase()}</span>
    </button>
  );
}

"use client";

// UbatKu — tiny language provider (BM default, persisted in localStorage).
import { createContext, useContext, useEffect, useState } from "react";
import { dict, type Dict, type Lang } from "@/lib/i18n";

const LangCtx = createContext<{
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Dict;
}>({ lang: "bm", setLang: () => {}, t: dict.bm });

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("bm");

  useEffect(() => {
    const saved = window.localStorage.getItem("ubatku:lang");
    if (saved === "en" || saved === "bm") setLangState(saved);
  }, []);

  const setLang = (l: Lang) => {
    window.localStorage.setItem("ubatku:lang", l);
    setLangState(l);
  };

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
  const { lang, setLang } = useLang();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === "bm" ? "en" : "bm")}
      className="rounded-full border border-teal-300 bg-white px-4 py-2.5 text-base font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
      aria-label="Toggle language"
    >
      {lang === "bm" ? "EN" : "BM"}
    </button>
  );
}

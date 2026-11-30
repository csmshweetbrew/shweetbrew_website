import React, { createContext, useContext, useState, useEffect } from "react";
import { Language } from "@/config/languages";
import { DESCRIPTION, PAGE_URL, TITLE } from "@/config/seo";

/** The home page has an address per language (SEO, 2026-11-30): English at /, Hebrew at /he */
const isHebrewPath = (path: string) => path === "/he" || path.startsWith("/he/");
const HOME_PATHS = ["/", "/he", "/he/"];

type LanguageContextType = {
  language: Language;
  setLanguage: (lang: Language) => void;
  isHebrew: boolean;
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // Read the saved language synchronously so the first render is already in the right
  // language (index.html sets lang/dir before paint too), instead of rendering English
  // and then switching.
  // /he always opens in Hebrew; otherwise the language they chose last time.
  const [language, setLanguageState] = useState<Language>(() => {
    if (isHebrewPath(window.location.pathname)) return "he";
    try {
      const saved = localStorage.getItem("shweet-brew-language");
      return saved === "he" ? "he" : "en";
    } catch {
      return "en";
    }
  });

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "he" ? "rtl" : "ltr";
    document.title = TITLE[language];
    document.querySelector('meta[name="description"]')?.setAttribute("content", DESCRIPTION[language]);
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", PAGE_URL[language]);
    // On the home page the address follows the language, so a shared link opens in the same language
    const { pathname, search, hash } = window.location;
    if (HOME_PATHS.includes(pathname)) {
      const want = language === "he" ? "/he" : "/";
      if (pathname !== want) window.history.replaceState(window.history.state, "", want + search + hash);
    }
    try { localStorage.setItem("shweet-brew-language", language); } catch { /* private window: just for this visit */ }
  }, [language]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "he" ? "rtl" : "ltr";
  };

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        isHebrew: language === "he",
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within LanguageProvider");
  }
  return context;
}

import { createContext, useContext, useEffect, useState } from "react";
import { translateToolText } from "../utils/toolTranslations";

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    try { return localStorage.getItem("greenImpactLanguage") === "fr" ? "fr" : "en"; }
    catch { return "en"; }
  });

  useEffect(() => {
    document.documentElement.lang = language;
    try { localStorage.setItem("greenImpactLanguage", language); } catch { /* Storage is optional. */ }
  }, [language]);

  return <LanguageContext.Provider value={{ language, setLanguage, t: (text) => translateToolText(text, language) }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

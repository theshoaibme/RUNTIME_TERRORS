import { createContext, useContext, useEffect, useState } from "react"
import type { Language, LocalizedText } from "@/types/ops"

interface LanguageContextValue {
  lang: Language
  setLang: (lang: Language) => void
  t: (text: LocalizedText) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

const LANG_STORAGE_KEY = "chabagan-ops-lang"

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY)
    return saved === "en" || saved === "bn" ? saved : "bn"
  })

  const setLang = (next: Language) => {
    setLangState(next)
    localStorage.setItem(LANG_STORAGE_KEY, next)
  }

  useEffect(() => {
    document.documentElement.lang = lang
    document.title =
      lang === "bn"
        ? "CHA-BAGAN OPS AI — কলাপাতা পে"
        : "CHA-BAGAN OPS AI — Kolapata Pay"
  }, [lang])

  const t = (text?: LocalizedText | null) => text?.[lang] ?? text?.en ?? ""

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) {
    throw new Error("useLanguage must be used within LanguageProvider")
  }
  return ctx
}

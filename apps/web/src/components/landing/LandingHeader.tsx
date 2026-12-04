import { LanguagesIcon, MoonIcon, SunIcon } from "lucide-react"
import { BrandLogo } from "@/components/ops/BrandLogo"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"

type LandingHeaderProps = {
  onLogin: () => void
}

export function LandingHeader({ onLogin }: LandingHeaderProps) {
  const { lang, setLang, t } = useLanguage()
  const { theme, setTheme } = useTheme()

  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)

  return (
    <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-sm">
      <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <BrandLogo compact />
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            onClick={() => setTheme(isDark ? "light" : "dark")}
          >
            {isDark ? <SunIcon /> : <MoonIcon />}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLang(lang === "bn" ? "en" : "bn")}
          >
            <LanguagesIcon data-icon="inline-start" />
            {lang === "bn" ? "English" : "বাংলা"}
          </Button>
          <Button size="sm" onClick={onLogin}>
            {t(UI_TEXT.landingNavLogin)}
          </Button>
        </div>
      </nav>
    </header>
  )
}

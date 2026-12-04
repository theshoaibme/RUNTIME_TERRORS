import { useNavigate } from "react-router-dom"
import { ArchitectureDiagram } from "@/components/landing/ArchitectureDiagram"
import { LandingVideo } from "@/components/landing/LandingVideo"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { Button } from "@/components/ui/button"

export function LandingArchitecture() {
  const navigate = useNavigate()
  const { t } = useLanguage()

  return (
    <div className="flex flex-col">
      <section className="py-16 md:py-24">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 text-center sm:px-6">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground md:text-5xl">
            {t(UI_TEXT.appTitle)}
          </h1>
          <p className="max-w-xl text-base text-foreground/75 md:text-lg">
            {t(UI_TEXT.landingHeroTitle)}
          </p>
          <Button size="lg" onClick={() => navigate("/login")}>
            {t(UI_TEXT.landingHeroCta)}
          </Button>
        </div>
      </section>

      <LandingVideo />

      <section id="architecture" className="pb-16 md:pb-24">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold tracking-tight text-foreground md:text-2xl">
              {t(UI_TEXT.landingArchTitle)}
            </h2>
            <p className="max-w-2xl text-sm text-foreground/70 md:text-base">
              {t(UI_TEXT.landingArchSubtitle)}
            </p>
          </div>
          <ArchitectureDiagram />
        </div>
      </section>
    </div>
  )
}

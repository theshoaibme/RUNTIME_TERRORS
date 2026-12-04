import {
  LANDING_OVERVIEW_VIDEO,
  youtubeEmbedUrl,
} from "@/components/landing/landing-config"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"

export function LandingVideo() {
  const { t } = useLanguage()
  const src = youtubeEmbedUrl(LANDING_OVERVIEW_VIDEO.youtubeId)

  return (
    <section id="overview-video" className="pb-12 md:pb-16">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold tracking-tight text-foreground md:text-2xl">
            {t(UI_TEXT.landingVideoTitle)}
          </h2>
          <p className="max-w-2xl text-sm text-foreground/70 md:text-base">
            {t(UI_TEXT.landingVideoSubtitle)}
          </p>
        </div>
        <div className="overflow-hidden rounded-4xl bg-muted/40 ring-1 ring-foreground/10">
          <div className="relative aspect-video w-full">
            <iframe
              title={t(UI_TEXT.landingVideoTitle)}
              src={src}
              className="absolute inset-0 size-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </div>
      </div>
    </section>
  )
}

import { LANDING_SHOWCASE_SLIDES } from "@/components/landing/landing-config"
import { SqueezeCarousel } from "@/components/landing/SqueezeCarousel"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"

export function LandingVideo() {
  const { t } = useLanguage()

  const slides = LANDING_SHOWCASE_SLIDES.map((slide) => ({
    id: slide.id,
    image: slide.image,
    imageAlt: t(UI_TEXT[slide.titleKey]),
    title: t(UI_TEXT[slide.titleKey]),
    description: t(UI_TEXT[slide.descriptionKey]),
    overlay: (
      <span className="text-sm font-medium tracking-tight text-white">
        {t(UI_TEXT[slide.titleKey])}
      </span>
    ),
  }))

  return (
    <section id="product-showcase" className="pb-12 md:pb-16">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6">
        <SqueezeCarousel
          slides={slides}
          label={t(UI_TEXT.landingShowcaseTitle)}
          prevLabel={t(UI_TEXT.landingShowcasePrev)}
          nextLabel={t(UI_TEXT.landingShowcaseNext)}
          autoplay
          interval={1500}
          hoverGrow
          radius={16}
          gap={16}
          height="clamp(140px, 40cqi, 440px)"
        />
      </div>
    </section>
  )
}

/**
 * Footer layout adapted from 21st.dev wordmark footer structure,
 * with a GitHub-style hex activity field rising toward the copy.
 */
import { Link } from "react-router-dom"
import { FooterActivityBackground } from "@/components/landing/FooterActivityBackground"
import { BrandLogo } from "@/components/ops/BrandLogo"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"

export function LandingFooter() {
  const { t } = useLanguage()

  const productLinks: Array<
    | { label: string; to: string; hash?: undefined }
    | { label: string; hash: string; to?: undefined }
  > = [
    { label: t(UI_TEXT.landingNavArchitecture), hash: "#architecture" },
    { label: t(UI_TEXT.landingShowcaseTitle), hash: "#product-showcase" },
    { label: t(UI_TEXT.landingNavLogin), to: "/login" },
  ]

  const companyLinks = [
    { label: t(UI_TEXT.landingPillar1Title), hash: "#architecture" },
    { label: t(UI_TEXT.landingPillar2Title), hash: "#architecture" },
    { label: t(UI_TEXT.landingPillar3Title), hash: "#architecture" },
  ]

  return (
    <footer className="relative mt-auto overflow-hidden bg-muted/25">
      <FooterActivityBackground />

      <div className="relative z-10 mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 md:pt-16 md:pb-20">
        <div className="grid gap-10 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:gap-16">
          <div className="flex flex-col gap-4">
            <BrandLogo />
            <p className="max-w-sm text-sm text-muted-foreground">
              {t(UI_TEXT.landingFooterTagline)}
            </p>
            <p className="flex items-center gap-2 text-xs font-medium text-foreground">
              <span
                className="size-1.5 shrink-0 rounded-full bg-emerald-500"
                aria-hidden
              />
              {t(UI_TEXT.landingFooterStatus)}
            </p>
            <p className="text-xs text-muted-foreground">
              {t(UI_TEXT.landingFooterCopyright)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              {productLinks.map((link) =>
                link.to ? (
                  <Link
                    key={link.label}
                    to={link.to}
                    className="text-sm text-foreground/80 transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                ) : (
                  <a
                    key={link.label}
                    href={link.hash}
                    className="text-sm text-foreground/80 transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </a>
                )
              )}
            </div>
            <div className="flex flex-col gap-2">
              {companyLinks.map((link) => (
                <a
                  key={link.label}
                  href={link.hash}
                  className="text-sm text-foreground/80 transition-colors hover:text-foreground"
                >
                  {link.label}
                </a>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-sm text-muted-foreground">
                {t(UI_TEXT.appSubtitle)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}

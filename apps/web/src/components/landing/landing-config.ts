/** Landing-page content configuration (no hardcoded values in UI). */

import type { UI_TEXT } from "@/i18n/translations"

type SlideCopyKey = keyof typeof UI_TEXT

/** Bump when screenshots are recaptured so browsers drop cached copies. */
const SCREENSHOT_VERSION = "2"

const screenshot = (name: string) =>
  `/landing/screenshots/${name}.png?v=${SCREENSHOT_VERSION}`

export type LandingShowcaseSlideConfig = {
  id: string
  image: string
  titleKey: SlideCopyKey
  descriptionKey: SlideCopyKey
}

export const LANDING_SHOWCASE_SLIDES: LandingShowcaseSlideConfig[] = [
  {
    id: "dashboard",
    image: screenshot("landing-dashboard"),
    titleKey: "landingSlideDashboardTitle",
    descriptionKey: "landingSlideDashboardDesc",
  },
  {
    id: "sli",
    image: screenshot("landing-sli"),
    titleKey: "landingSlideSliTitle",
    descriptionKey: "landingSlideSliDesc",
  },
  {
    id: "attribution",
    image: screenshot("landing-attribution"),
    titleKey: "landingSlideAttributionTitle",
    descriptionKey: "landingSlideAttributionDesc",
  },
  {
    id: "recovery",
    image: screenshot("landing-recovery"),
    titleKey: "landingSlideRecoveryTitle",
    descriptionKey: "landingSlideRecoveryDesc",
  },
  {
    id: "agent",
    image: screenshot("landing-agent"),
    titleKey: "landingSlideAgentTitle",
    descriptionKey: "landingSlideAgentDesc",
  },
  {
    id: "logs",
    image: screenshot("landing-logs"),
    titleKey: "landingSlideLogsTitle",
    descriptionKey: "landingSlideLogsDesc",
  },
  {
    id: "observability",
    image: screenshot("landing-observability"),
    titleKey: "landingSlideObservabilityTitle",
    descriptionKey: "landingSlideObservabilityDesc",
  },
]

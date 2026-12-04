import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"

interface BrandLogoProps {
  compact?: boolean
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  const { t } = useLanguage()

  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="size-8 shrink-0 text-primary dark:text-[color-mix(in_oklch,var(--primary)_72%,white)]"
        aria-hidden="true"
      >
        <path
          d="M8 28C8 15 16 7 29 7C29 20 21 28 8 28Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M7 22H13L16 14L20 23L23 17H28"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="flex flex-col leading-none">
        <div className="flex items-baseline gap-1.5">
          <span className="text-sm font-bold tracking-tight text-foreground">
            CHA-BAGAN
          </span>
          <span className="text-xs font-semibold tracking-wider text-primary dark:text-[color-mix(in_oklch,var(--primary)_72%,white)]">
            OPS AI
          </span>
        </div>
        {!compact && (
          <span className="mt-1 text-[11px] font-medium text-muted-foreground">
            {t(UI_TEXT.appSubtitle)}
          </span>
        )}
      </div>
    </div>
  )
}

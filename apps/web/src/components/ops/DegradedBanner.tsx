import { t as i18nT } from "@cha-bagan/i18n"
import { AlertTriangleIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import type { ServerDegradedReason } from "@/lib/backend-sync"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

interface DegradedBannerProps {
  serverDegraded: boolean
  reasons: ServerDegradedReason[]
}

function formatSince(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

export function DegradedBanner({ serverDegraded, reasons }: DegradedBannerProps) {
  const { t, lang } = useLanguage()

  return (
    <Alert variant="destructive" role="status" aria-live="polite">
      <AlertTriangleIcon aria-hidden />
      <AlertTitle>{t(UI_TEXT.degradedBannerTitle)}</AlertTitle>
      <AlertDescription className="flex flex-col gap-1">
        <span>{t(serverDegraded ? UI_TEXT.degradedBannerServerDesc : UI_TEXT.degradedBannerDesc)}</span>
        {reasons.length > 0 && (
          <ul className="flex flex-col gap-0.5 text-xs">
            {reasons.map((reason) => (
              <li key={reason.id}>
                {i18nT(lang, reason.key, reason.params)}{" "}
                <span className="tabular-nums">
                  ({t(UI_TEXT.degradedReasonSince)} {formatSince(reason.since)})
                </span>
              </li>
            ))}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  )
}

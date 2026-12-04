import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import type { UnifiedLogItem } from "@/types/ops"
import { Badge } from "@/components/ui/badge"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

interface LogDetailSheetProps {
  entry: UnifiedLogItem | null
  onOpenChange: (open: boolean) => void
}

export function LogDetailSheet({ entry, onOpenChange }: LogDetailSheetProps) {
  const { t } = useLanguage()

  return (
    <Sheet open={entry !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{t(UI_TEXT.logsDetailTitle)}</SheetTitle>
          <SheetDescription>{t(UI_TEXT.logsDetailDesc)}</SheetDescription>
        </SheetHeader>

        {entry && (
          <div className="flex flex-col gap-4 px-4 pb-6 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{entry.category}</Badge>
              <Badge
                variant={
                  entry.level === "ERROR" || entry.level === "BLOCKED"
                    ? "destructive"
                    : entry.level === "WARN"
                      ? "secondary"
                      : "outline"
                }
              >
                {entry.level}
              </Badge>
              {entry.incidentId && (
                <Badge variant="secondary" className="font-mono">
                  {entry.incidentId}
                </Badge>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{t(UI_TEXT.logsColMessage)}</span>
              <p className="break-words text-sm leading-relaxed">{entry.message}</p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">{t(UI_TEXT.logsFieldTimestamp)}</span>
                <span className="font-mono text-xs tabular-nums">{entry.timestamp}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">{t(UI_TEXT.logsFieldSource)}</span>
                <span className="font-mono text-xs">{entry.source}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">{t(UI_TEXT.logsFieldEventType)}</span>
                <span className="font-mono text-xs">{entry.eventType}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">{t(UI_TEXT.logsFieldCategory)}</span>
                <span className="font-mono text-xs">{entry.category}</span>
              </div>
              {entry.traceId && (
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">{t(UI_TEXT.logsFieldTraceId)}</span>
                  <span className="font-mono text-xs break-all">{entry.traceId}</span>
                </div>
              )}
              {entry.requestId && (
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">{t(UI_TEXT.logsFieldRequestId)}</span>
                  <span className="font-mono text-xs break-all">{entry.requestId}</span>
                </div>
              )}
              {entry.responseFlags && (
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">{t(UI_TEXT.logsFieldFlags)}</span>
                  <span className="font-mono text-xs">{entry.responseFlags}</span>
                </div>
              )}
              {entry.reporter && (
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">{t(UI_TEXT.logsFieldReporter)}</span>
                  <span className="font-mono text-xs">{entry.reporter}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{t(UI_TEXT.logsFieldRawJson)}</span>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 font-mono text-xs">
                {JSON.stringify(entry, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

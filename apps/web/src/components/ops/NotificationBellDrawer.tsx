import { BellIcon, BellRingIcon, CheckCheckIcon, CheckCircle2Icon, CheckIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"

export function NotificationBellDrawer() {
  const { t } = useLanguage()
  const {
    alerts,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useOps()

  const firingCount = alerts.filter((a) => a.firing).length
  const totalBadge = unreadNotificationCount > 0 ? unreadNotificationCount : firingCount

  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label={t(UI_TEXT.alertsTitle)}
          />
        }
      >
        <BellIcon data-icon="inline-start" />
        {totalBadge > 0 && <Badge variant="destructive">{totalBadge}</Badge>}
      </SheetTrigger>
      <SheetContent
        side="right"
        closeLabel={t(UI_TEXT.closeDrawer)}
        className="flex flex-col gap-0 p-0"
      >
        <SheetHeader className="p-4 pb-3">
          <SheetTitle>{t(UI_TEXT.alertsTitle)}</SheetTitle>
          <SheetDescription>{t(UI_TEXT.alertsDrawerSub)}</SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 px-4 pb-4">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  {t(UI_TEXT.keyAlertsSection)}
                </span>
                <Badge variant={firingCount > 0 ? "destructive" : "secondary"}>
                  {firingCount}
                </Badge>
              </div>
              <div className="flex flex-col gap-2">
                {alerts.map((al) => (
                  <Alert key={al.id} variant={al.firing ? "destructive" : "default"}>
                    {al.firing ? <BellRingIcon /> : <CheckCircle2Icon />}
                    <AlertTitle className="flex items-center justify-between gap-2">
                      <span>{t(al.title)}</span>
                      <Badge variant={al.firing ? "destructive" : "secondary"} className="shrink-0">
                        {al.firing ? t(UI_TEXT.statusActive) : t(UI_TEXT.statusClear)}
                      </Badge>
                    </AlertTitle>
                    <AlertDescription>{t(al.plainMeaning)}</AlertDescription>
                  </Alert>
                ))}
              </div>
            </div>

            <Separator />

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t(UI_TEXT.notificationsTitle)}
                  </span>
                  {unreadNotificationCount > 0 && (
                    <Badge variant="destructive">{unreadNotificationCount}</Badge>
                  )}
                </div>
                {unreadNotificationCount > 0 && (
                  <Button variant="ghost" size="sm" onClick={markAllNotificationsRead}>
                    <CheckCheckIcon data-icon="inline-start" />
                    {t(UI_TEXT.markAllReadBtn)}
                  </Button>
                )}
              </div>

              {notifications.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  {t(UI_TEXT.notificationsEmpty)}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className="flex flex-col gap-1.5 rounded-md bg-muted/40 p-3 text-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {!n.read && (
                            <span
                              className="size-2 shrink-0 rounded-full bg-emerald-500"
                              aria-label={t(UI_TEXT.unreadLabel)}
                            />
                          )}
                          <span className="truncate font-medium text-foreground">
                            {t(n.title)}
                          </span>
                        </div>
                        <Badge
                          variant={n.severity === "SEV-1" ? "destructive" : "secondary"}
                          className="shrink-0"
                        >
                          {n.severity}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{t(n.message)}</p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          {n.timestamp}
                        </span>
                        {!n.read && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => markNotificationRead(n.id)}
                          >
                            <CheckIcon data-icon="inline-start" />
                            {t(UI_TEXT.markReadBtn)}
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  )
}

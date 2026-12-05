import {
  BellIcon,
  BellRingIcon,
  CheckCheckIcon,
  CheckCircle2Icon,
  CheckIcon,
  Trash2Icon,
} from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export function NotificationBellDrawer() {
  const { t } = useLanguage()
  const {
    alerts,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
  } = useOps()

  const firingCount = alerts.filter((a) => a.firing).length
  const sortedAlerts = [...alerts].sort((a, b) => Number(b.firing) - Number(a.firing))

  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className={unreadNotificationCount > 0 ? "gap-1.5 pl-2.5 pr-1.5" : "px-2"}
            aria-label={t(UI_TEXT.alertsTitle)}
          />
        }
      >
        <BellIcon data-icon="inline-start" />
        {unreadNotificationCount > 0 && (
          <Badge variant="destructive">{unreadNotificationCount}</Badge>
        )}
      </SheetTrigger>
      <SheetContent side="right" className="flex h-full flex-col gap-0 p-0">
        <SheetHeader className="p-4 pb-2 pr-12">
          <SheetTitle>{t(UI_TEXT.alertsTitle)}</SheetTitle>
          {(unreadNotificationCount > 0 || notifications.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2">
              {unreadNotificationCount > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={markAllNotificationsRead}
                >
                  <CheckCheckIcon data-icon="inline-start" />
                  {t(UI_TEXT.markAllReadBtn)}
                </Button>
              )}
              {notifications.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={clearNotifications}
                >
                  <Trash2Icon data-icon="inline-start" />
                  {t(UI_TEXT.clearAllBtn)}
                </Button>
              )}
            </div>
          )}
        </SheetHeader>

        <Tabs defaultValue="notifications" className="flex min-h-0 flex-1 flex-col">
          <div className="px-4 pt-1 pb-2">
            <TabsList className="w-full">
              <TabsTrigger value="notifications" className="gap-1.5">
                <span>{t(UI_TEXT.notificationsTitle)}</span>
                {unreadNotificationCount > 0 && (
                  <Badge variant="destructive">{unreadNotificationCount}</Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="alerts" className="gap-1.5">
                <span>{t(UI_TEXT.keyAlertsSection)}</span>
                {firingCount > 0 && (
                  <Badge variant="destructive">{firingCount}</Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea className="min-h-0 flex-1 px-4 pb-4">
            <TabsContent value="notifications" className="mt-0 flex flex-col gap-2">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                  <BellIcon className="size-6 text-muted-foreground/60" />
                  <p className="text-xs text-muted-foreground">
                    {t(UI_TEXT.notificationsEmpty)}
                  </p>
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex flex-col gap-1.5 rounded-lg p-3 text-sm transition-colors ${
                      n.read ? "bg-muted/30" : "bg-muted/60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {!n.read && (
                          <span
                            className="size-2 shrink-0 rounded-full bg-primary"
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
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t(n.message)}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {n.timestamp}
                      </span>
                      {!n.read && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => markNotificationRead(n.id)}
                        >
                          <CheckIcon data-icon="inline-start" />
                          {t(UI_TEXT.markReadBtn)}
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </TabsContent>

            <TabsContent value="alerts" className="mt-0 flex flex-col gap-2">
              {sortedAlerts.map((al) => (
                <Alert key={al.id} variant={al.firing ? "destructive" : "default"}>
                  {al.firing ? <BellRingIcon /> : <CheckCircle2Icon />}
                  <AlertTitle className="flex items-center justify-between gap-2">
                    <span>{t(al.title)}</span>
                    <Badge
                      variant={al.firing ? "destructive" : "secondary"}
                      className="shrink-0"
                    >
                      {al.firing ? t(UI_TEXT.statusFiring) : t(UI_TEXT.alertOkBadge)}
                    </Badge>
                  </AlertTitle>
                  <AlertDescription>{t(al.plainMeaning)}</AlertDescription>
                </Alert>
              ))}
            </TabsContent>
          </ScrollArea>
        </Tabs>
      </SheetContent>
    </Sheet>
  )
}

import { lazy, Suspense } from "react"
import {
  ActivityIcon,
  AlertTriangleIcon,
  BellIcon,
  BellRingIcon,
  BotIcon,
  CheckCircle2Icon,
  FileSearchIcon,
  LanguagesIcon,
  LayoutDashboardIcon,
  MoonIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  SunIcon,
} from "lucide-react"
import { useTheme } from "@/components/theme-provider"
import { useLanguage } from "@/i18n/context"
import { ROLE_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import type { NavSection, RoleId } from "@/types/ops"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Switch } from "@/components/ui/switch"
import { Skeleton } from "@/components/ui/skeleton"

const OverviewPage = lazy(() =>
  import("@/pages/OverviewPage").then((m) => ({ default: m.OverviewPage }))
)
const SliBudgetPage = lazy(() =>
  import("@/pages/SliBudgetPage").then((m) => ({ default: m.SliBudgetPage }))
)
const AttributionPage = lazy(() =>
  import("@/pages/AttributionPage").then((m) => ({ default: m.AttributionPage }))
)
const RecoveryPage = lazy(() =>
  import("@/pages/RecoveryPage").then((m) => ({ default: m.RecoveryPage }))
)
const AgentControlPage = lazy(() =>
  import("@/pages/AgentControlPage").then((m) => ({ default: m.AgentControlPage }))
)
const AlertsHistoryPage = lazy(() =>
  import("@/pages/AlertsHistoryPage").then((m) => ({ default: m.AlertsHistoryPage }))
)

const NAV_ITEMS: { id: NavSection; icon: React.ComponentType; labelKey: keyof typeof UI_TEXT }[] = [
  { id: "overview", icon: LayoutDashboardIcon, labelKey: "navOverview" },
  { id: "sli", icon: ActivityIcon, labelKey: "navSli" },
  { id: "attribution", icon: FileSearchIcon, labelKey: "navAttribution" },
  { id: "recovery", icon: ShieldCheckIcon, labelKey: "navRecovery" },
  { id: "agent", icon: BotIcon, labelKey: "navAgent" },
  { id: "alerts", icon: BellRingIcon, labelKey: "navAlerts" },
]

export function OpsShell() {
  const { lang, setLang, t } = useLanguage()
  const { theme, setTheme } = useTheme()
  const {
    activeNav,
    setActiveNav,
    role,
    setRole,
    degradedMode,
    setDegradedMode,
    autonomy,
    alerts,
    resetDemo,
  } = useOps()

  const firingCount = alerts.filter((a) => a.firing).length

  const renderPage = () => {
    switch (activeNav) {
      case "overview":
        return <OverviewPage />
      case "sli":
        return <SliBudgetPage />
      case "attribution":
        return <AttributionPage />
      case "recovery":
        return <RecoveryPage />
      case "agent":
        return <AgentControlPage />
      case "alerts":
        return <AlertsHistoryPage />
    }
  }

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="p-4">
          <div className="flex flex-col gap-1">
            <span className="text-base font-bold tracking-tight">{t(UI_TEXT.appTitle)}</span>
            <span className="text-xs text-muted-foreground">{t(UI_TEXT.appSubtitle)}</span>
          </div>
        </SidebarHeader>
        <Separator />
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>{t(UI_TEXT.navGroupMain)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon
                  return (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton
                        isActive={activeNav === item.id}
                        onClick={() => setActiveNav(item.id)}
                      >
                        <Icon />
                        <span>{t(UI_TEXT[item.labelKey])}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{t(UI_TEXT.degradedMode)}</span>
            <Switch checked={degradedMode} onCheckedChange={setDegradedMode} />
          </div>
          <Button variant="outline" size="sm" onClick={resetDemo}>
            <RotateCcwIcon data-icon="inline-start" />
            {t(UI_TEXT.resetDemo)}
          </Button>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex items-center gap-3">
            <SidebarTrigger />
            <Separator orientation="vertical" className="h-5" />
            <Badge variant="outline">{autonomy}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Role Selector */}
            <Select
              value={role}
              onValueChange={(v) => {
                if (v) setRole(v as RoleId)
              }}
            >
              <SelectTrigger className="w-48">
                <SelectValue>{t(ROLE_LABELS[role].label)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {(Object.keys(ROLE_LABELS) as RoleId[]).map((r) => (
                    <SelectItem key={r} value={r}>
                      {t(ROLE_LABELS[r].label)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            {/* Notification Bell with Side Drawer */}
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
                {firingCount > 0 && (
                  <Badge variant="destructive">{firingCount}</Badge>
                )}
              </SheetTrigger>
              <SheetContent side="right">
                <SheetHeader>
                  <SheetTitle>{t(UI_TEXT.alertsTitle)}</SheetTitle>
                  <SheetDescription>
                    {lang === "bn"
                      ? "সিস্টেমের বর্তমান সতর্কতাগুলো এখানে দেখুন।"
                      : "Live platform alerts at a glance."}
                  </SheetDescription>
                </SheetHeader>
                <div className="flex flex-col gap-3 px-4 pb-4">
                  {alerts.map((al) => (
                    <Alert key={al.id} variant={al.firing ? "destructive" : "default"}>
                      {al.firing ? <BellRingIcon /> : <CheckCircle2Icon />}
                      <AlertTitle className="flex items-center justify-between gap-2">
                        <span>{t(al.title)}</span>
                        <Badge variant={al.firing ? "destructive" : "secondary"}>
                          {al.firing
                            ? lang === "bn"
                              ? "সক্রিয়"
                              : "ACTIVE"
                            : lang === "bn"
                              ? "স্বাভাবিক"
                              : "OK"}
                        </Badge>
                      </AlertTitle>
                      <AlertDescription>{t(al.plainMeaning)}</AlertDescription>
                    </Alert>
                  ))}
                </div>
              </SheetContent>
            </Sheet>

            {/* Single Theme Toggle Button */}
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </Button>

            {/* Single Language Toggle Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLang(lang === "bn" ? "en" : "bn")}
            >
              <LanguagesIcon data-icon="inline-start" />
              {lang === "bn" ? "English" : "বাংলা"}
            </Button>
          </div>
        </header>

        <main className="flex flex-col gap-6 p-4 md:p-6">
          <Alert>
            <ShieldCheckIcon />
            <AlertTitle>
              {t(UI_TEXT.roleLabel)}: {t(ROLE_LABELS[role].label)}
            </AlertTitle>
            <AlertDescription>{t(ROLE_LABELS[role].desc)}</AlertDescription>
          </Alert>
          {degradedMode && (
            <Alert variant="destructive">
              <AlertTriangleIcon />
              <AlertTitle>{t(UI_TEXT.degradedBannerTitle)}</AlertTitle>
              <AlertDescription>{t(UI_TEXT.degradedBannerDesc)}</AlertDescription>
            </Alert>
          )}
          <Suspense
            fallback={
              <div className="flex flex-col gap-4">
                <Skeleton className="h-24 w-full" />
                <div className="grid gap-4 md:grid-cols-3">
                  <Skeleton className="h-36 w-full" />
                  <Skeleton className="h-36 w-full" />
                  <Skeleton className="h-36 w-full" />
                </div>
              </div>
            }
          >
            {renderPage()}
          </Suspense>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}

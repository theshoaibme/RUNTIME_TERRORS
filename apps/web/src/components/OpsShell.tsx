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
  LogOutIcon,
  MoonIcon,
  RotateCcwIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SunIcon,
  UserIcon,
  WifiIcon,
  WifiOffIcon,
} from "lucide-react"
import { useTheme } from "@/components/theme-provider"
import { useLanguage } from "@/i18n/context"
import { ROLE_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import type { NavSection, RoleId } from "@/types/ops"
import { SidebarSettingsDialog } from "@/components/ops/SidebarSettingsDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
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
import { Skeleton } from "@/components/ui/skeleton"
import { LoginPage } from "@/pages/LoginPage"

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
const ProfilePage = lazy(() =>
  import("@/pages/ProfilePage").then((m) => ({ default: m.ProfilePage }))
)

const ROLE_NAV: Record<RoleId, NavSection[]> = {
  sre: ["overview", "sli", "attribution", "recovery", "agent", "alerts", "profile"],
  platform: ["overview", "attribution", "recovery", "sli", "agent", "profile"],
  owner: ["overview", "attribution", "recovery", "alerts", "profile"],
  manager: ["overview", "sli", "alerts", "profile"],
}
const NAV_ITEMS: { id: NavSection; icon: React.ComponentType; labelKey: keyof typeof UI_TEXT }[] = [
  { id: "overview", icon: LayoutDashboardIcon, labelKey: "navOverview" },
  { id: "sli", icon: ActivityIcon, labelKey: "navSli" },
  { id: "attribution", icon: FileSearchIcon, labelKey: "navAttribution" },
  { id: "recovery", icon: ShieldCheckIcon, labelKey: "navRecovery" },
  { id: "agent", icon: BotIcon, labelKey: "navAgent" },
  { id: "alerts", icon: BellRingIcon, labelKey: "navAlerts" },
  { id: "profile", icon: UserIcon, labelKey: "navProfile" },
]

export function OpsShell() {
  const { lang, setLang, t } = useLanguage()
  const { theme, setTheme } = useTheme()
  const {
    currentUser,
    role,
    isLoading,
    backendConnected,
    activeNav,
    setActiveNav,
    degradedMode,
    setDegradedMode,
    autonomy,
    alerts,
    logout,
    resetDemo,
  } = useOps()

  if (!currentUser) {
    return <LoginPage />
  }

  const visibleNavItems = NAV_ITEMS.filter((item) => ROLE_NAV[role].includes(item.id))
  const firingCount = alerts.filter((a) => a.firing).length
  const activeNavItem = visibleNavItems.find((n) => n.id === activeNav) ?? visibleNavItems[0]
  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)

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
      case "profile":
        return <ProfilePage key={currentUser.id} />
    }
  }

  return (
    <SidebarProvider className="w-full">
      <Sidebar>
        <SidebarHeader className="p-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt={t(UI_TEXT.appTitle)}
              className="size-10 shrink-0 rounded-md object-cover"
            />
          </div>
        </SidebarHeader>
        <Separator />
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>{t(UI_TEXT.navGroupMain)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {visibleNavItems.map((item) => {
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
        <SidebarFooter className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={
                        backendConnected
                          ? t(UI_TEXT.backendLiveBadge)
                          : t(UI_TEXT.backendOfflineBadge)
                      }
                    />
                  }
                >
                  {backendConnected ? (
                    <WifiIcon className="text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <WifiOffIcon className="text-muted-foreground" />
                  )}
                </TooltipTrigger>
                <TooltipContent side="top">
                  {backendConnected ? t(UI_TEXT.backendLiveBadge) : t(UI_TEXT.backendOfflineBadge)}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={
                        degradedMode
                          ? t(UI_TEXT.degradedBadge)
                          : autonomy === "L0"
                            ? t(UI_TEXT.killSwitchActiveBadge)
                            : `${autonomy} • ${t(UI_TEXT.liveHealthyBadge)}`
                      }
                    />
                  }
                >
                  {degradedMode || autonomy === "L0" ? (
                    <ShieldAlertIcon className="text-destructive" />
                  ) : (
                    <ShieldCheckIcon className="text-emerald-600 dark:text-emerald-400" />
                  )}
                </TooltipTrigger>
                <TooltipContent side="top">
                  {degradedMode
                    ? t(UI_TEXT.degradedBadge)
                    : autonomy === "L0"
                      ? t(UI_TEXT.killSwitchActiveBadge)
                      : `${autonomy} • ${t(UI_TEXT.liveHealthyBadge)}`}
                </TooltipContent>
              </Tooltip>
            </div>

            <SidebarSettingsDialog
              degradedMode={degradedMode}
              onDegradedModeChange={setDegradedMode}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" disabled={degradedMode} onClick={resetDemo}>
              <RotateCcwIcon data-icon="inline-start" />
              {t(UI_TEXT.resetDemo)}
            </Button>
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOutIcon data-icon="inline-start" />
              {t(UI_TEXT.logoutBtn)}
            </Button>
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset className="w-full min-w-0 flex-1 overflow-x-hidden">
        <header className="flex flex-wrap items-center justify-between gap-2 bg-card px-4 py-3">
          <div className="flex items-center gap-3">
            <SidebarTrigger />
            <Separator orientation="vertical" className="h-5" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <span>{t(UI_TEXT.appTitle)}</span>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:inline-flex" />
                <BreadcrumbItem>
                  <BreadcrumbPage>{t(UI_TEXT[activeNavItem.labelKey])}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                {firingCount > 0 && <Badge variant="destructive">{firingCount}</Badge>}
              </SheetTrigger>
              <SheetContent side="right">
                <SheetHeader>
                  <SheetTitle>{t(UI_TEXT.alertsTitle)}</SheetTitle>
                  <SheetDescription>{t(UI_TEXT.alertsDrawerSub)}</SheetDescription>
                </SheetHeader>
                <div className="flex flex-col gap-3 px-4 pb-4">
                  {alerts.map((al) => (
                    <Alert key={al.id} variant={al.firing ? "destructive" : "default"}>
                      {al.firing ? <BellRingIcon /> : <CheckCircle2Icon />}
                      <AlertTitle className="flex items-center justify-between gap-2">
                        <span>{t(al.title)}</span>
                        <Badge variant={al.firing ? "destructive" : "secondary"}>
                          {al.firing ? t(UI_TEXT.statusActive) : t(UI_TEXT.statusClear)}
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
              aria-label={isDark ? t(UI_TEXT.switchToLight) : t(UI_TEXT.switchToDark)}
              onClick={() => setTheme(isDark ? "light" : "dark")}
            >
              {isDark ? <SunIcon /> : <MoonIcon />}
            </Button>

            {/* Single Language Toggle Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLang(lang === "bn" ? "en" : "bn")}
            >
              <LanguagesIcon data-icon="inline-start" />
              {t(UI_TEXT.langToggleLabel)}
            </Button>

            {/* Icon-only User Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={t(UI_TEXT.navProfile)}
                  />
                }
              >
                <UserIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="flex flex-col gap-1">
                    <span className="font-medium text-foreground">{t(currentUser.name)}</span>
                    <Badge variant="secondary" className="w-fit">
                      {t(ROLE_LABELS[role].label)}
                    </Badge>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => setActiveNav("profile")}>
                    <span>{t(UI_TEXT.navProfile)}</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={logout}>
                    <span>{t(UI_TEXT.logoutBtn)}</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <div className="flex w-full min-w-0 flex-1 flex-col gap-5 p-3 sm:p-4 md:p-6">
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
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Skeleton className="h-32 w-full" />
                  <Skeleton className="h-32 w-full" />
                  <Skeleton className="h-32 w-full" />
                  <Skeleton className="h-32 w-full" />
                </div>
              </div>
            }
          >
            {isLoading ? (
              <div className="flex flex-col gap-4">
                <Skeleton className="h-24 w-full" />
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Skeleton className="h-32 w-full" />
                  <Skeleton className="h-32 w-full" />
                  <Skeleton className="h-32 w-full" />
                  <Skeleton className="h-32 w-full" />
                </div>
              </div>
            ) : (
              renderPage()
            )}
          </Suspense>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}

import { useEffect, useRef, useState } from "react"
import {
  ActivityIcon,
  AlertTriangleIcon,
  BellRingIcon,
  BotIcon,
  ClipboardCheckIcon,
  CpuIcon,
  FileSearchIcon,
  HeartPulseIcon,
  LanguagesIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MoonIcon,
  RotateCcwIcon,
  ScrollTextIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SunIcon,
  UserIcon,
  WifiIcon,
  WifiOffIcon,
} from "lucide-react"
import { useTheme } from "@/components/theme-provider"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { canRoleAccessNav, ROLE_NAV } from "@/lib/routes"
import type { NavSection } from "@/types/ops"
import { BrandLogo } from "@/components/ops/BrandLogo"
import { NotificationBellDrawer } from "@/components/ops/NotificationBellDrawer"
import { ProfileDropdownMenu } from "@/components/ops/ProfileDropdownMenu"
import { HeaderGuideMenu, RoleGuideTourDialog } from "@/components/ops/RoleGuideTour"
import { SidebarSettingsDialog } from "@/components/ops/SidebarSettingsDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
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
import { LandingPage } from "@/pages/LandingPage"
import { LoginPage } from "@/pages/LoginPage"
import { OverviewPage } from "@/pages/OverviewPage"
import { SliBudgetPage } from "@/pages/SliBudgetPage"
import { AttributionPage } from "@/pages/AttributionPage"
import { RecoveryPage } from "@/pages/RecoveryPage"
import { AgentControlPage } from "@/pages/AgentControlPage"
import { WorkersPage } from "@/pages/WorkersPage"
import { LogsPage } from "@/pages/LogsPage"
import { ObservabilityPage } from "@/pages/ObservabilityPage"
import { PirLearningPage } from "@/pages/PirLearningPage"
import { AlertsHistoryPage } from "@/pages/AlertsHistoryPage"
import { ProfilePage } from "@/pages/ProfilePage"

const NAV_ITEMS: { id: NavSection; icon: React.ComponentType; labelKey: keyof typeof UI_TEXT }[] = [
  { id: "overview", icon: LayoutDashboardIcon, labelKey: "navOverview" },
  { id: "sli", icon: ActivityIcon, labelKey: "navSli" },
  { id: "attribution", icon: FileSearchIcon, labelKey: "navAttribution" },
  { id: "recovery", icon: ShieldCheckIcon, labelKey: "navRecovery" },
  { id: "agent", icon: BotIcon, labelKey: "navAgent" },
  { id: "workers", icon: CpuIcon, labelKey: "navWorkers" },
  { id: "logs", icon: ScrollTextIcon, labelKey: "navLogs" },
  { id: "observability", icon: HeartPulseIcon, labelKey: "navObservability" },
  { id: "pir", icon: ClipboardCheckIcon, labelKey: "navPir" },
  { id: "alerts", icon: BellRingIcon, labelKey: "navAlerts" },
  { id: "profile", icon: UserIcon, labelKey: "navProfile" },
]

export function OpsShell() {
  const { lang, setLang, t } = useLanguage()
  const { theme, setTheme } = useTheme()
  // Unauthenticated entry is always the landing homepage; login is opt-in only.
  const [authView, setAuthView] = useState<"landing" | "login">("landing")
  const {
    currentUser,
    role,
    backendConnected,
    activeNav,
    setActiveNav,
    degradedMode,
    setDegradedMode,
    autonomy,
    logout,
    resetDemo,
  } = useOps()
  const hadSessionRef = useRef(Boolean(currentUser))

  useEffect(() => {
    if (hadSessionRef.current && !currentUser) {
      setAuthView("landing")
    }
    hadSessionRef.current = Boolean(currentUser)
  }, [currentUser])

  const handleLogout = () => {
    logout()
    setAuthView("landing")
  }

  const [guideOpen, setGuideOpen] = useState(false)
  const [guideStep, setGuideStep] = useState(0)
  const [completedByRole, setCompletedByRole] = useState<Record<string, string[]>>(() => {
    try {
      const raw = localStorage.getItem("chabagan_guide_done_map")
      return raw ? (JSON.parse(raw) as Record<string, string[]>) : {}
    } catch {
      return {}
    }
  })

  const completedStepIds = completedByRole[role] ?? []

  const handleMarkStepDone = (stepId: string) => {
    setCompletedByRole((prev) => {
      const current = prev[role] ?? []
      if (current.includes(stepId)) return prev
      const next = { ...prev, [role]: [...current, stepId] }
      try {
        localStorage.setItem("chabagan_guide_done_map", JSON.stringify(next))
      } catch {
        // ignore storage errors
      }
      return next
    })
  }

  const handleStartTour = (stepIndex = 0) => {
    setGuideStep(stepIndex)
    setGuideOpen(true)
  }

  const handleRestartTour = () => {
    setCompletedByRole((prev) => {
      const next = { ...prev, [role]: [] }
      try {
        localStorage.setItem("chabagan_guide_done_map", JSON.stringify(next))
        localStorage.removeItem(`chabagan_guide_skipped_${role}`)
      } catch {
        // ignore storage errors
      }
      return next
    })
    setGuideStep(0)
    setGuideOpen(true)
  }

  const handleSkipFullGuide = () => {
    try {
      localStorage.setItem(`chabagan_guide_skipped_${role}`, "1")
    } catch {
      // ignore storage errors
    }
    setGuideOpen(false)
  }

  if (!currentUser) {
    if (authView === "login") {
      return (
        <LoginPage
          onBack={() => setAuthView("landing")}
        />
      )
    }
    return (
      <LandingPage
        onLogin={() => setAuthView("login")}
      />
    )
  }

  const visibleNavItems = NAV_ITEMS.filter((item) => ROLE_NAV[role].includes(item.id))
  const activeNavItem = visibleNavItems.find((n) => n.id === activeNav) ?? visibleNavItems[0]
  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)

  const renderPage = () => {
    const safeNav = canRoleAccessNav(role, activeNav) ? activeNav : "overview"
    switch (safeNav) {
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
      case "workers":
        return <WorkersPage />
      case "logs":
        return <LogsPage />
      case "observability":
        return <ObservabilityPage />
      case "pir":
        return <PirLearningPage />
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
          <BrandLogo />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>{t(UI_TEXT.navGroupMain)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu data-tour="sidebar-nav">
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
            <Button variant="outline" size="sm" onClick={handleLogout}>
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

          <div data-tour="header-controls" className="flex flex-wrap items-center gap-2">
            {/* Role-Based Guide List */}
            <HeaderGuideMenu
              role={role}
              completedStepIds={completedStepIds}
              onStartTour={handleStartTour}
              onRestartTour={handleRestartTour}
              onNavigate={setActiveNav}
            />

            {/* Notification Bell with Live Alerts & Notifications Feed */}
            <NotificationBellDrawer />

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

            {/* Redesigned shadcn Profile Dropdown Menu */}
            <ProfileDropdownMenu />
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
          <div className="flex flex-col gap-5">{renderPage()}</div>
        </div>
      </SidebarInset>
      <RoleGuideTourDialog
        open={guideOpen}
        role={role}
        stepIndex={guideStep}
        onStepChange={setGuideStep}
        onMarkStepDone={handleMarkStepDone}
        onSkipAll={handleSkipFullGuide}
        onClose={handleSkipFullGuide}
        onNavigate={setActiveNav}
      />
    </SidebarProvider>
  )
}

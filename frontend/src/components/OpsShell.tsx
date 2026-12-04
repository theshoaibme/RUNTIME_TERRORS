import {
  ActivityIcon,
  AlertTriangleIcon,
  BellRingIcon,
  BotIcon,
  FileSearchIcon,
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
import type { Language, NavSection, RoleId } from "@/types/ops"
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { OverviewPage } from "@/pages/OverviewPage"
import { SliBudgetPage } from "@/pages/SliBudgetPage"
import { AttributionPage } from "@/pages/AttributionPage"
import { RecoveryPage } from "@/pages/RecoveryPage"
import { AgentControlPage } from "@/pages/AgentControlPage"
import { AlertsHistoryPage } from "@/pages/AlertsHistoryPage"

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
    resetDemo,
  } = useOps()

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

            {/* Theme Switcher: Light / Dark */}
            <ToggleGroup
              value={[theme === "dark" ? "dark" : "light"]}
              onValueChange={(vals) => {
                const next = vals[0]
                if (next === "light" || next === "dark") setTheme(next)
              }}
            >
              <ToggleGroupItem value="light" aria-label={lang === "bn" ? "লাইট মোড" : "Light mode"}>
                <SunIcon />
                <span>{lang === "bn" ? "লাইট" : "Light"}</span>
              </ToggleGroupItem>
              <ToggleGroupItem value="dark" aria-label={lang === "bn" ? "ডার্ক মোড" : "Dark mode"}>
                <MoonIcon />
                <span>{lang === "bn" ? "ডার্ক" : "Dark"}</span>
              </ToggleGroupItem>
            </ToggleGroup>

            {/* Language Switcher: Bangla first, English second */}
            <ToggleGroup
              value={[lang]}
              onValueChange={(vals) => {
                const next = vals[0] as Language | undefined
                if (next) setLang(next)
              }}
            >
              <ToggleGroupItem value="bn">বাংলা</ToggleGroupItem>
              <ToggleGroupItem value="en">EN</ToggleGroupItem>
            </ToggleGroup>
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
          {renderPage()}
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}

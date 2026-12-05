import { useState } from "react"
import { ChevronsUpDownIcon, LanguagesIcon, LogOutIcon, RotateCcwIcon, SettingsIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { ROLE_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { hasPermission } from "@/lib/routes"
import { SidebarSettingsDialog } from "@/components/ops/SidebarSettingsDialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"

interface SidebarUserMenuProps {
  showBreadcrumb?: boolean
  onShowBreadcrumbChange?: (checked: boolean) => void
}

export function SidebarUserMenu({
  showBreadcrumb = false,
  onShowBreadcrumbChange,
}: SidebarUserMenuProps) {
  const { lang, setLang, t } = useLanguage()
  const { currentUser, role, degradedMode, serverDegraded, setDegradedMode, resetDemo, logout } =
    useOps()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const canConfigureSystem =
    hasPermission(role, "slo:configure") || hasPermission(role, "agent:run")

  if (!currentUser) return null

  const initials = currentUser.name.en
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <SidebarMenuButton
                  size="lg"
                  className="data-open:bg-sidebar-accent data-open:text-sidebar-accent-foreground"
                />
              }
            >
              <Avatar className="size-8 shrink-0 rounded-full">
                <AvatarFallback className="rounded-full bg-primary/15 text-xs font-semibold text-primary dark:bg-primary/20 dark:text-[color-mix(in_oklch,var(--primary)_72%,white)]">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold text-foreground">
                  {t(currentUser.name)}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {t(ROLE_LABELS[role].label)}
                </span>
              </div>
              <ChevronsUpDownIcon className="ml-auto size-4 shrink-0 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" sideOffset={8} className="w-60">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="flex items-center gap-2.5 py-2">
                  <Avatar className="size-8 shrink-0 rounded-full">
                    <AvatarFallback className="rounded-full bg-muted text-xs font-semibold text-foreground">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {t(currentUser.name)}
                    </span>
                    <Badge variant="secondary" className="w-fit">
                      {t(ROLE_LABELS[role].label)}
                    </Badge>
                  </div>
                </DropdownMenuLabel>
              </DropdownMenuGroup>

              <DropdownMenuSeparator />

              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => setLang(lang === "bn" ? "en" : "bn")}>
                  <LanguagesIcon />
                  <span>{t(UI_TEXT.langToggleLabel)}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
                  <SettingsIcon />
                  <span>{t(UI_TEXT.settingsTitle)}</span>
                </DropdownMenuItem>
                {canConfigureSystem && (
                  <DropdownMenuItem disabled={degradedMode} onClick={resetDemo}>
                    <RotateCcwIcon />
                    <span>{t(UI_TEXT.resetDemo)}</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuGroup>

              <DropdownMenuSeparator />

              <DropdownMenuGroup>
                <DropdownMenuItem variant="destructive" onClick={logout}>
                  <LogOutIcon />
                  <span>{t(UI_TEXT.logoutBtn)}</span>
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <SidebarSettingsDialog
        degradedMode={degradedMode}
        degradedModeLocked={serverDegraded}
        onDegradedModeChange={setDegradedMode}
        canConfigureSystem={canConfigureSystem}
        showBreadcrumb={showBreadcrumb}
        onShowBreadcrumbChange={onShowBreadcrumbChange}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        showTrigger={false}
      />
    </>
  )
}

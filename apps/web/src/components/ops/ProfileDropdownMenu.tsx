import { useNavigate } from "react-router-dom"
import { LogOutIcon, UserIcon, UsersIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { ROLE_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function ProfileDropdownMenu() {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const { currentUser, users, role, loginAsDemoUser, setActiveNav, logout } = useOps()

  if (!currentUser) return null

  const initials = currentUser.name.en
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  return (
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
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-3 py-2">
            <Avatar className="size-9 shrink-0">
              <AvatarFallback className="bg-muted text-xs font-semibold text-foreground">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-sm font-semibold text-foreground">
                {t(currentUser.name)}
              </span>
              <span className="truncate text-xs font-normal text-muted-foreground">
                {currentUser.email}
              </span>
              <div className="flex flex-wrap items-center gap-1 pt-1">
                <Badge variant="secondary">{t(ROLE_LABELS[role].label)}</Badge>
                <Badge variant="outline">{currentUser.team}</Badge>
              </div>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => setActiveNav("profile")}>
            <UserIcon />
            <span>{t(UI_TEXT.navProfile)}</span>
          </DropdownMenuItem>

          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <UsersIcon />
              <span>{t(UI_TEXT.roleLabel)}</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-60">
              <DropdownMenuRadioGroup
                value={currentUser.id}
                onValueChange={(nextUserId) => {
                  if (nextUserId) {
                    loginAsDemoUser(nextUserId)
                  }
                }}
              >
                {users.map((u) => (
                  <DropdownMenuRadioItem key={u.id} value={u.id}>
                    <div className="flex flex-col">
                      <span className="text-xs font-medium">{t(u.name)}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {t(ROLE_LABELS[u.role].label)}
                      </span>
                    </div>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem
            variant="destructive"
            onClick={() => {
              logout()
              navigate("/", { replace: true })
            }}
          >
            <LogOutIcon />
            <span>{t(UI_TEXT.logoutBtn)}</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

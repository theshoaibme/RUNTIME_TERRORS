import { useState } from "react"
import { LogOutIcon, UserIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { ROLE_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"

export function ProfileSheetDrawer() {
  const { t } = useLanguage()
  const { currentUser, users, services, role, loginAsDemoUser, setActiveNav, logout } = useOps()
  const [open, setOpen] = useState(false)

  if (!currentUser) return null

  const initials = currentUser.name.en
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  const ownedServices = services.filter((svc) => svc.team === currentUser.team)

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={t(UI_TEXT.navProfile)}
          />
        }
      >
        <UserIcon />
      </SheetTrigger>
      <SheetContent side="right" className="flex flex-col justify-between">
        <div className="flex flex-col gap-5">
          <SheetHeader>
            <SheetTitle>{t(UI_TEXT.navProfile)}</SheetTitle>
            <SheetDescription>{t(UI_TEXT.profileSub)}</SheetDescription>
          </SheetHeader>

          <div className="flex items-center gap-3 px-4">
            <Avatar className="size-12">
              <AvatarFallback className="bg-muted text-sm font-semibold text-foreground">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="truncate text-base font-semibold text-foreground">
                {t(currentUser.name)}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {currentUser.email}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {currentUser.phone}
              </span>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <Badge variant="secondary">{t(ROLE_LABELS[role].label)}</Badge>
                <Badge variant="outline">{currentUser.team}</Badge>
              </div>
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-2 px-4">
            <span className="text-xs font-medium text-muted-foreground">
              {t(UI_TEXT.roleLabel)}
            </span>
            <Select
              value={currentUser.id}
              onValueChange={(nextUserId) => {
                if (nextUserId) {
                  loginAsDemoUser(nextUserId)
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue>
                  {t(currentUser.name)} · {t(ROLE_LABELS[role].label)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {t(u.name)} · {t(ROLE_LABELS[u.role].label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t(ROLE_LABELS[role].desc)}</p>
          </div>

          {ownedServices.length > 0 && (
            <div className="flex flex-col gap-2 px-4">
              <span className="text-xs font-medium text-muted-foreground">
                {t(UI_TEXT.ownedServicesTitle)}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ownedServices.map((svc) => (
                  <Badge key={svc.id} variant="secondary">
                    {svc.name}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>

        <SheetFooter className="flex flex-col gap-2 px-4 pb-4">
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              setActiveNav("profile")
              setOpen(false)
            }}
          >
            {t(UI_TEXT.navProfile)}
          </Button>
          <Button
            variant="destructive"
            className="w-full"
            onClick={() => {
              setOpen(false)
              logout()
            }}
          >
            <LogOutIcon data-icon="inline-start" />
            {t(UI_TEXT.logoutBtn)}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

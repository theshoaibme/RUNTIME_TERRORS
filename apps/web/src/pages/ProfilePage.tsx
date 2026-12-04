import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { CheckCircle2Icon, LogOutIcon, SaveIcon, ShieldAlertIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { ROLE_LABELS, UI_TEXT } from "@/i18n/translations"
import { TourTarget } from "@/components/ui/tour"
import { useOps } from "@/context/OpsContext"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { RoleId } from "@/types/ops"

const ROLE_PERMISSIONS: Record<
  RoleId,
  { key: keyof typeof UI_TEXT; allowed: boolean }[]
> = {
  super_admin: [
    { key: "permApprove", allowed: true },
    { key: "permExecute", allowed: true },
    { key: "permEditCause", allowed: true },
    { key: "permAgentControl", allowed: true },
  ],
  sre: [
    { key: "permApprove", allowed: true },
    { key: "permExecute", allowed: true },
    { key: "permEditCause", allowed: true },
    { key: "permAgentControl", allowed: true },
  ],
  platform: [
    { key: "permApprove", allowed: true },
    { key: "permExecute", allowed: true },
    { key: "permEditCause", allowed: true },
    { key: "permAgentControl", allowed: true },
  ],
  owner: [
    { key: "permApprove", allowed: true },
    { key: "permEditCause", allowed: true },
    { key: "permExecute", allowed: false },
    { key: "permAgentControl", allowed: false },
  ],
  manager: [
    { key: "permReadOnlyBudget", allowed: true },
    { key: "permApprove", allowed: false },
    { key: "permExecute", allowed: false },
    { key: "permAgentControl", allowed: false },
  ],
}

export function ProfilePage() {
  const navigate = useNavigate()
  const { t, lang } = useLanguage()
  const { currentUser, services, degradedMode, updateProfile, logout } = useOps()

  const [nameBn, setNameBn] = useState(currentUser?.name.bn ?? "")
  const [nameEn, setNameEn] = useState(currentUser?.name.en ?? "")
  const [email, setEmail] = useState(currentUser?.email ?? "")
  const [team, setTeam] = useState(currentUser?.team ?? "")
  const [phone, setPhone] = useState(currentUser?.phone ?? "")

  if (!currentUser) return null

  const initials = currentUser.name.en
    .split(" ")
    .map((n) => n[0])
    .join("")

  const ownedServices = services.filter((s) => s.team === currentUser.team)
  const permissions = ROLE_PERMISSIONS[currentUser.role]

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    updateProfile({ nameBn, nameEn, email, team, phone })
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.profileTitle)}</h1>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            logout()
            navigate("/", { replace: true })
          }}
        >
          <LogOutIcon data-icon="inline-start" />
          {t(UI_TEXT.logoutBtn)}
        </Button>
      </div>

      {/* User Summary + Role Permissions + Owned Services */}
      <TourTarget tourId="profile-card" className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Avatar className="size-12">
                  <AvatarFallback>{initials}</AvatarFallback>
                </Avatar>
                <div className="flex flex-col gap-1">
                  <CardTitle>{t(currentUser.name)}</CardTitle>
                  <CardDescription>{currentUser.email}</CardDescription>
                </div>
              </div>
              <Badge variant="default">{t(ROLE_LABELS[currentUser.role].label)}</Badge>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <span className="text-xs font-medium text-muted-foreground">
              {t(UI_TEXT.ownedServicesTitle)} ({currentUser.team})
            </span>
            <div className="flex flex-wrap gap-2">
              {ownedServices.length > 0 ? (
                ownedServices.map((s) => (
                  <Badge key={s.id} variant="secondary">
                    {s.name}
                  </Badge>
                ))
              ) : (
                <Badge variant="outline">{t(UI_TEXT.profileAllServices)}</Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t(UI_TEXT.permissionsTitle)}</CardTitle>
            <CardDescription>{t(ROLE_LABELS[currentUser.role].desc)}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {permissions.map((perm) => (
              <div key={perm.key} className="flex items-center gap-2 text-sm">
                {perm.allowed ? (
                  <CheckCircle2Icon className="text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <ShieldAlertIcon className="text-muted-foreground" />
                )}
                <span className={perm.allowed ? undefined : "text-muted-foreground line-through"}>
                  {t(UI_TEXT[perm.key])}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </TourTarget>

      {/* Edit Profile Form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.profileEditTitle)}</CardTitle>
        </CardHeader>
        <form onSubmit={handleSave}>
          <CardContent className="pb-6">
            <FieldGroup>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="prof-name-bn">
                    {lang === "bn" ? "নাম (বাংলা)" : "Name (Bangla)"}
                  </FieldLabel>
                  <Input
                    id="prof-name-bn"
                    value={nameBn}
                    onChange={(e) => setNameBn(e.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="prof-name-en">
                    {lang === "bn" ? "নাম (ইংরেজি)" : "Name (English)"}
                  </FieldLabel>
                  <Input
                    id="prof-name-en"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    required
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="prof-email">
                    {lang === "bn" ? "ইমেইল" : "Email"}
                  </FieldLabel>
                  <Input
                    id="prof-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="prof-phone">
                    {lang === "bn" ? "ফোন নম্বর" : "Phone"}
                  </FieldLabel>
                  <Input
                    id="prof-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor="prof-team">
                  {lang === "bn" ? "টিম" : "Team"}
                </FieldLabel>
                <Input
                  id="prof-team"
                  value={team}
                  onChange={(e) => setTeam(e.target.value)}
                />
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter>
            <Button type="submit" disabled={degradedMode}>
              <SaveIcon data-icon="inline-start" />
              {t(UI_TEXT.saveLabel)}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}

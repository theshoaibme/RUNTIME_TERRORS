import { useState } from "react"
import { LogOutIcon, SaveIcon, ShieldCheckIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { ROLE_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export function ProfilePage() {
  const { t, lang } = useLanguage()
  const { currentUser, updateProfile, logout } = useOps()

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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    updateProfile({ nameBn, nameEn, email, team, phone })
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.profileTitle)}</h1>
          <p className="text-sm text-muted-foreground">{t(UI_TEXT.profileSub)}</p>
        </div>
        <Button variant="outline" size="sm" onClick={logout}>
          <LogOutIcon data-icon="inline-start" />
          {t(UI_TEXT.logoutBtn)}
        </Button>
      </div>

      {/* User Summary + Assigned Role */}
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
        <CardContent>
          <Alert>
            <ShieldCheckIcon />
            <AlertTitle>
              {lang === "bn" ? "নির্ধারিত ভূমিকা" : "Assigned Role"}:{" "}
              {t(ROLE_LABELS[currentUser.role].label)}
            </AlertTitle>
            <AlertDescription>{t(ROLE_LABELS[currentUser.role].desc)}</AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      {/* Edit Profile Form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {lang === "bn" ? "তথ্য পরিবর্তন করুন" : "Edit Profile Information"}
          </CardTitle>
          <CardDescription>
            {lang === "bn"
              ? "পরিবর্তনগুলো ব্রাউজারে সংরক্ষিত থাকবে।"
              : "Updates are saved persistently in your browser."}
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSave}>
          <CardContent>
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
                <FieldDescription>
                  {lang === "bn"
                    ? "ভূমিকা (Role) অ্যাডমিন কর্তৃক নির্ধারিত।"
                    : "Your operational role is assigned by your organization."}
                </FieldDescription>
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter>
            <Button type="submit">
              <SaveIcon data-icon="inline-start" />
              {lang === "bn" ? "তথ্য সংরক্ষণ করুন" : "Save Changes"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}

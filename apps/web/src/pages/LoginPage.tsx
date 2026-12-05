import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { LanguagesIcon, LogInIcon, MoonIcon, SunIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { ROLE_LABELS, UI_TEXT } from "@/i18n/translations"
import { BrandLogo } from "@/components/ops/BrandLogo"
import { useOps } from "@/context/OpsContext"
import { useTheme } from "@/components/theme-provider"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"

export function LoginPage() {
  const navigate = useNavigate()
  const { lang, setLang, t } = useLanguage()
  const { theme, setTheme } = useTheme()
  const { users, loginWithCredentials, loginAsDemoUser } = useOps()

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)

  const enterApp = () => {
    navigate("/", { replace: true })
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const ok = loginWithCredentials(email, password)
    setErrorMsg(ok ? null : t(UI_TEXT.loginInvalidCreds))
    if (ok) enterApp()
  }

  return (
    <div className="flex min-h-svh flex-col justify-between p-4 md:p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => navigate("/")}>
            {t(UI_TEXT.loginBack)}
          </Button>
          <Link to="/" className="inline-flex">
            <BrandLogo compact />
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={isDark ? t(UI_TEXT.switchToLight) : t(UI_TEXT.switchToDark)}
            onClick={() => setTheme(isDark ? "light" : "dark")}
          >
            {isDark ? <SunIcon /> : <MoonIcon />}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLang(lang === "bn" ? "en" : "bn")}
          >
            <LanguagesIcon data-icon="inline-start" />
            {t(UI_TEXT.langToggleLabel)}
          </Button>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-col gap-4 py-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{t(UI_TEXT.loginTitle)}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {errorMsg && (
              <Alert variant="destructive">
                <AlertTitle>{t(UI_TEXT.loginErrorTitle)}</AlertTitle>
                <AlertDescription>{errorMsg}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <FieldGroup>
                <Field data-invalid={Boolean(errorMsg) || undefined}>
                  <FieldLabel htmlFor="login-email">{t(UI_TEXT.loginEmailLabel)}</FieldLabel>
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="tanvir@kolapata.example"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </Field>
                <Field data-invalid={Boolean(errorMsg) || undefined}>
                  <FieldLabel htmlFor="login-password">{t(UI_TEXT.loginPasswordLabel)}</FieldLabel>
                  <Input
                    id="login-password"
                    type="password"
                    placeholder="demo1234"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </Field>
              </FieldGroup>
              <Button type="submit" className="w-full">
                <LogInIcon data-icon="inline-start" />
                {t(UI_TEXT.loginSignInBtn)}
              </Button>
            </form>

            <Separator />

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {t(UI_TEXT.loginQuickTitle)}
              </span>
              <div className="grid gap-2">
                {users.map((u) => {
                  const initials = u.name.en
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                  return (
                    <Button
                      key={u.id}
                      type="button"
                      variant="outline"
                      className="justify-between"
                      onClick={() => {
                        loginAsDemoUser(u.id)
                        enterApp()
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <Avatar className="size-6">
                          <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                        </Avatar>
                        <span>{t(u.name)}</span>
                      </span>
                      <Badge variant="secondary">{t(ROLE_LABELS[u.role].label)}</Badge>
                    </Button>
                  )
                })}
              </div>
            </div>
          </CardContent>
          <CardFooter className="text-xs text-muted-foreground">
            {t(UI_TEXT.appSubtitle)}
          </CardFooter>
        </Card>
      </div>

      <div />
    </div>
  )
}

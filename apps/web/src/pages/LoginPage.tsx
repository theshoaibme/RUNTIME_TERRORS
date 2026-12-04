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
  CardDescription,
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
  const [error, setError] = useState(false)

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
    setError(!ok)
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
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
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
            {lang === "bn" ? "English" : "বাংলা"}
          </Button>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-col gap-6 py-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{t(UI_TEXT.loginTitle)}</CardTitle>
            <CardDescription>{t(UI_TEXT.loginSub)}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {error && (
              <Alert variant="destructive">
                <AlertTitle>
                  {lang === "bn" ? "লগইন ব্যর্থ হয়েছে" : "Sign-in failed"}
                </AlertTitle>
                <AlertDescription>
                  {lang === "bn"
                    ? "ইমেইল বা পাসওয়ার্ড সঠিক নয় (পাসওয়ার্ড: demo1234)।"
                    : "Invalid email or password (demo password: demo1234)."}
                </AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <FieldGroup>
                <Field data-invalid={error || undefined}>
                  <FieldLabel htmlFor="login-email">
                    {lang === "bn" ? "ইমেইল" : "Email"}
                  </FieldLabel>
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="tanvir@kolapata.example"
                    aria-invalid={error || undefined}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </Field>
                <Field data-invalid={error || undefined}>
                  <FieldLabel htmlFor="login-password">
                    {lang === "bn" ? "পাসওয়ার্ড" : "Password"}
                  </FieldLabel>
                  <Input
                    id="login-password"
                    type="password"
                    placeholder="demo1234"
                    aria-invalid={error || undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </Field>
              </FieldGroup>
              <Button type="submit" className="w-full">
                <LogInIcon data-icon="inline-start" />
                {lang === "bn" ? "প্রবেশ করুন" : "Sign In"}
              </Button>
            </form>

            <Separator />

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {lang === "bn"
                  ? "অথবা ১ ক্লিকে ডেমো অ্যাকাউন্ট বেছে নিন:"
                  : "Or quick sign-in with an assigned user:"}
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

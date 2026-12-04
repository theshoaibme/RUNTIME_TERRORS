import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { GitBranchIcon, LanguagesIcon, LogInIcon, MoonIcon, SunIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { ROLE_LABELS, UI_TEXT } from "@/i18n/translations"
import type { RoleId } from "@/types/ops"
import type { GitProviderId } from "@/components/ops/GitHubConfigDialog"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export function LoginPage() {
  const navigate = useNavigate()
  const { lang, setLang, t } = useLanguage()
  const { theme, setTheme } = useTheme()
  const { users, loginWithCredentials, loginAsDemoUser, loginWithGitToken } = useOps()

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [gitProvider, setGitProvider] = useState<GitProviderId>("github")
  const [gitBaseUrl, setGitBaseUrl] = useState("")
  const [gitToken, setGitToken] = useState("")
  const [gitRole, setGitRole] = useState<RoleId>("platform")
  const [gitLoading, setGitLoading] = useState(false)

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

  const handleGitLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setGitLoading(true)
    setErrorMsg(null)
    const res = await loginWithGitToken({
      provider: gitProvider,
      baseUrl: gitBaseUrl.trim() || undefined,
      token: gitToken,
      role: gitRole,
    })
    setGitLoading(false)
    if (!res.ok) {
      setErrorMsg(res.message || t(UI_TEXT.loginInvalidCreds))
      return
    }
    enterApp()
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

      <div className="mx-auto flex w-full max-w-md flex-col gap-6 py-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{t(UI_TEXT.loginTitle)}</CardTitle>
            <CardDescription>{t(UI_TEXT.loginSub)}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {errorMsg && (
              <Alert variant="destructive">
                <AlertTitle>{t(UI_TEXT.loginErrorTitle)}</AlertTitle>
                <AlertDescription>{errorMsg}</AlertDescription>
              </Alert>
            )}

            <Tabs defaultValue="email" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="email">{t(UI_TEXT.gitEmailTab)}</TabsTrigger>
                <TabsTrigger value="git">{t(UI_TEXT.gitSignInTab)}</TabsTrigger>
              </TabsList>

              <TabsContent value="email" className="pt-3">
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
              </TabsContent>

              <TabsContent value="git" className="pt-3">
                <form onSubmit={(e) => void handleGitLogin(e)} className="flex flex-col gap-3">
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="login-git-provider">{t(UI_TEXT.gitProviderLabel)}</FieldLabel>
                      <Select
                        value={gitProvider}
                        onValueChange={(v) => setGitProvider((v as GitProviderId) || "github")}
                      >
                        <SelectTrigger id="login-git-provider">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="github">GitHub</SelectItem>
                          <SelectItem value="gitlab">GitLab</SelectItem>
                          <SelectItem value="gitea">Gitea / Forgejo</SelectItem>
                          <SelectItem value="bitbucket">Bitbucket</SelectItem>
                          <SelectItem value="custom">Custom Git API</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    {gitProvider === "custom" && (
                      <Field>
                        <FieldLabel htmlFor="login-git-url">{t(UI_TEXT.gitBaseUrlLabel)}</FieldLabel>
                        <Input
                          id="login-git-url"
                          placeholder="https://git.company.com/api/v1"
                          value={gitBaseUrl}
                          onChange={(e) => setGitBaseUrl(e.target.value)}
                        />
                      </Field>
                    )}
                    <Field>
                      <FieldLabel htmlFor="login-git-token">{t(UI_TEXT.githubTokenLabel)}</FieldLabel>
                      <Input
                        id="login-git-token"
                        type="password"
                        autoComplete="off"
                        placeholder="ghp_... / glpat-..."
                        value={gitToken}
                        onChange={(e) => setGitToken(e.target.value)}
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="login-git-role">{t(UI_TEXT.roleLabel)}</FieldLabel>
                      <Select
                        value={gitRole}
                        onValueChange={(v) => setGitRole((v as RoleId) || "platform")}
                      >
                        <SelectTrigger id="login-git-role">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(Object.keys(ROLE_LABELS) as RoleId[]).map((r) => (
                            <SelectItem key={r} value={r}>
                              {t(ROLE_LABELS[r].label)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  </FieldGroup>
                  <Button type="submit" className="w-full" disabled={gitLoading}>
                    <GitBranchIcon data-icon="inline-start" />
                    {t(UI_TEXT.gitSignInBtn)}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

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

import { useEffect, useState } from "react"
import { CheckCircle2Icon, GitBranchIcon, ShieldCheckIcon, XCircleIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { apiFetch } from "@/lib/api"
import { postBackendAction } from "@/lib/backend-sync"
import { STAT_TONE } from "@/lib/status-styles"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"

export type GitProviderId = "github" | "gitlab" | "gitea" | "bitbucket" | "custom"

export interface GitHubPublicConfig {
  provider: GitProviderId
  baseUrl: string
  enabled: boolean
  owner: string
  repo: string
  baseBranch: string
  hasToken: boolean
  tokenMasked: string
}

interface GitHubTestResult {
  ok: boolean
  status: number
  provider: GitProviderId
  repoFullName: string
  defaultBranch: string
  latencyMs: number
  message: string
}

const PROVIDER_DEFAULTS: Record<GitProviderId, string> = {
  github: "https://api.github.com",
  gitlab: "https://gitlab.com/api/v4",
  gitea: "https://gitea.com/api/v1",
  bitbucket: "https://api.bitbucket.org/2.0",
  custom: "",
}

export function GitHubConfigDialog({ disabled }: { disabled?: boolean }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [provider, setProvider] = useState<GitProviderId>("github")
  const [baseUrl, setBaseUrl] = useState("")
  const [enabled, setEnabled] = useState(false)
  const [owner, setOwner] = useState("")
  const [repo, setRepo] = useState("")
  const [baseBranch, setBaseBranch] = useState("main")
  const [token, setToken] = useState("")
  const [tokenMasked, setTokenMasked] = useState("")
  const [hasToken, setHasToken] = useState(false)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testResult, setTestResult] = useState<GitHubTestResult | null>(null)

  useEffect(() => {
    if (!open) return
    void apiFetch<{ git: GitHubPublicConfig }>("/config/git")
      .then((res) => {
        if (res?.git) {
          setProvider(res.git.provider ?? "github")
          setBaseUrl(res.git.baseUrl ?? "")
          setEnabled(res.git.enabled)
          setOwner(res.git.owner)
          setRepo(res.git.repo)
          setBaseBranch(res.git.baseBranch || "main")
          setHasToken(res.git.hasToken)
          setTokenMasked(res.git.tokenMasked)
        }
      })
      .catch(() => {
        // backend offline
      })
  }, [open])

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const res = (await postBackendAction("/config/git/test", "POST", {
        provider,
        baseUrl: baseUrl.trim() || undefined,
        owner: owner.trim() || undefined,
        repo: repo.trim() || undefined,
        token: token.trim() || undefined,
      })) as GitHubTestResult
      setTestResult(res)
    } catch (err) {
      setTestResult({
        ok: false,
        status: 400,
        provider,
        repoFullName: owner && repo ? `${owner}/${repo}` : "",
        defaultBranch: "",
        latencyMs: 0,
        message: err instanceof Error ? err.message : t(UI_TEXT.aiTestFail),
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = (await postBackendAction("/config/git", "POST", {
        provider,
        baseUrl: baseUrl.trim() || undefined,
        enabled,
        owner: owner.trim(),
        repo: repo.trim(),
        baseBranch: baseBranch.trim() || "main",
        token: token.trim() || undefined,
      })) as { git: GitHubPublicConfig }
      if (res?.git) {
        setHasToken(res.git.hasToken)
        setTokenMasked(res.git.tokenMasked)
        setToken("")
      }
      toast.add({ title: t(UI_TEXT.githubSavedToast), type: "success" })
      setOpen(false)
    } catch (err) {
      toast.add({
        title: err instanceof Error ? err.message : t(UI_TEXT.aiTestFail),
        type: "error",
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" disabled={disabled} />}>
        <GitBranchIcon data-icon="inline-start" />
        {t(UI_TEXT.githubConfigBtn)}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-8">
            <DialogTitle>{t(UI_TEXT.githubDialogTitle)}</DialogTitle>
            <Badge
              variant={hasToken && enabled ? "secondary" : "outline"}
              className={hasToken && enabled ? STAT_TONE.healthy : undefined}
            >
              {hasToken && enabled ? t(UI_TEXT.aiConfiguredBadge) : t(UI_TEXT.aiFallbackBadge)}
            </Badge>
          </div>
          <DialogDescription>{t(UI_TEXT.githubDialogDesc)}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="gh-enabled">{t(UI_TEXT.llmEnabledLabel)}</Label>
            <Switch id="gh-enabled" checked={enabled} onCheckedChange={setEnabled} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="git-provider">{t(UI_TEXT.gitProviderLabel)}</Label>
              <Select
                value={provider}
                onValueChange={(v) => setProvider((v as GitProviderId) || "github")}
              >
                <SelectTrigger id="git-provider">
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
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="git-base-url">{t(UI_TEXT.gitBaseUrlLabel)}</Label>
              <Input
                id="git-base-url"
                placeholder={PROVIDER_DEFAULTS[provider] || "https://git.company.com/api/v1"}
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="gh-owner">{t(UI_TEXT.githubOwnerLabel)}</Label>
              <Input
                id="gh-owner"
                placeholder="theshoaibme"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="gh-repo">{t(UI_TEXT.githubRepoLabel)}</Label>
              <Input
                id="gh-repo"
                placeholder="infra-mesh"
                value={repo}
                onChange={(e) => setRepo(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="gh-branch">{t(UI_TEXT.githubBranchLabel)}</Label>
              <Input
                id="gh-branch"
                placeholder="main"
                value={baseBranch}
                onChange={(e) => setBaseBranch(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="gh-token">{t(UI_TEXT.githubTokenLabel)}</Label>
                {hasToken && tokenMasked && (
                  <span className="font-mono text-xs text-muted-foreground">{tokenMasked}</span>
                )}
              </div>
              <Input
                id="gh-token"
                type="password"
                autoComplete="off"
                placeholder={hasToken ? tokenMasked : "ghp_... / glpat-..."}
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
            </div>
          </div>

          <Alert>
            <ShieldCheckIcon />
            <AlertDescription className="text-xs">{t(UI_TEXT.aiSecurityHint)}</AlertDescription>
          </Alert>

          {testResult && (
            <Alert variant={testResult.ok ? "default" : "destructive"}>
              {testResult.ok ? <CheckCircle2Icon /> : <XCircleIcon />}
              <AlertTitle className="flex items-center justify-between gap-2">
                <span>{testResult.ok ? t(UI_TEXT.aiTestOk) : t(UI_TEXT.aiTestFail)}</span>
                <Badge variant="outline" className="tabular-nums">
                  {testResult.latencyMs}ms • {testResult.repoFullName || "-"}
                </Badge>
              </AlertTitle>
              <AlertDescription className="text-xs break-all">
                {testResult.message}
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="flex flex-row flex-wrap items-center justify-between gap-2 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={testing || saving}
            onClick={() => void handleTest()}
          >
            {testing ? t(UI_TEXT.aiTestingLabel) : t(UI_TEXT.aiTestBtn)}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving || testing}
            onClick={() => void handleSave()}
          >
            {t(UI_TEXT.llmSaveBtn)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { useEffect, useState } from "react"
import { CheckCircle2Icon, PlugZapIcon, ShieldCheckIcon, XCircleIcon } from "lucide-react"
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
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"

export interface LlmPublicConfig {
  enabled: boolean
  baseUrl: string
  model: string
  hasApiKey: boolean
  apiKeyMasked: string
}

interface LlmTestResult {
  ok: boolean
  status: number
  model: string
  latencyMs: number
  message: string
}

interface LlmConfigDialogProps {
  disabled?: boolean
  onSaved?: (cfg: LlmPublicConfig) => void
}

export function LlmConfigDialog({ disabled, onSaved }: LlmConfigDialogProps) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [baseUrl, setBaseUrl] = useState("")
  const [model, setModel] = useState("")
  const [apiKey, setApiKey] = useState("")
  const [apiKeyMasked, setApiKeyMasked] = useState("")
  const [hasApiKey, setHasApiKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testResult, setTestResult] = useState<LlmTestResult | null>(null)

  useEffect(() => {
    void apiFetch<{ llm: LlmPublicConfig }>("/config/llm")
      .then((res) => {
        if (res?.llm) {
          setEnabled(res.llm.enabled)
          setBaseUrl(res.llm.baseUrl)
          setModel(res.llm.model)
          setHasApiKey(res.llm.hasApiKey)
          setApiKeyMasked(res.llm.apiKeyMasked)
        }
      })
      .catch(() => {
        // backend offline
      })
  }, [open])

  const handleTest = async () => {
    if (!apiKey.trim() && !hasApiKey) {
      setTestResult({
        ok: false,
        status: 400,
        model: model.trim(),
        latencyMs: 0,
        message: t(UI_TEXT.aiTestFail),
      })
      return
    }
    setTesting(true)
    setTestResult(null)
    try {
      const res = (await postBackendAction("/config/llm/test", "POST", {
        baseUrl: baseUrl.trim() || undefined,
        model: model.trim() || undefined,
        apiKey: apiKey.trim() || undefined,
      })) as LlmTestResult
      setTestResult(res)
    } catch (err) {
      setTestResult({
        ok: false,
        status: 400,
        model: model.trim(),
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
      const res = (await postBackendAction("/config/llm", "POST", {
        enabled,
        baseUrl: baseUrl.trim() || undefined,
        model: model.trim() || undefined,
        apiKey: apiKey.trim() || undefined,
      })) as { llm: LlmPublicConfig }
      if (res?.llm) {
        setEnabled(res.llm.enabled)
        setBaseUrl(res.llm.baseUrl)
        setModel(res.llm.model)
        setHasApiKey(res.llm.hasApiKey)
        setApiKeyMasked(res.llm.apiKeyMasked)
        setApiKey("")
        onSaved?.(res.llm)
      }
      toast.add({ title: t(UI_TEXT.llmSavedToast), type: "success" })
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

  const isConfigured = hasApiKey && enabled

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant={isConfigured ? "secondary" : "outline"}
            size="sm"
            disabled={disabled}
            className={isConfigured ? STAT_TONE.healthy : undefined}
          />
        }
      >
        <PlugZapIcon data-icon="inline-start" />
        {isConfigured ? t(UI_TEXT.llmConfiguredBtn) : t(UI_TEXT.llmConfigureBtn)}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-8">
            <DialogTitle>{t(UI_TEXT.aiConfigDialogTitle)}</DialogTitle>
            <Badge
              variant={hasApiKey && enabled ? "secondary" : "outline"}
              className={hasApiKey && enabled ? STAT_TONE.healthy : undefined}
            >
              {hasApiKey && enabled ? t(UI_TEXT.aiConfiguredBadge) : t(UI_TEXT.aiFallbackBadge)}
            </Badge>
          </div>
          <DialogDescription>{t(UI_TEXT.aiConfigDialogDesc)}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="dialog-llm-enabled">{t(UI_TEXT.llmEnabledLabel)}</Label>
            <Switch
              id="dialog-llm-enabled"
              checked={enabled}
              onCheckedChange={setEnabled}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dialog-llm-base-url">{t(UI_TEXT.llmBaseUrlLabel)}</Label>
            <Input
              id="dialog-llm-base-url"
              placeholder="https://agentrouter.org/v1"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dialog-llm-model">{t(UI_TEXT.llmModelLabel)}</Label>
            <Input
              id="dialog-llm-model"
              placeholder="deepseek-v4.1-flash"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="dialog-llm-api-key">{t(UI_TEXT.llmApiKeyLabel)}</Label>
              {hasApiKey && apiKeyMasked && (
                <span className="font-mono text-xs text-muted-foreground">{apiKeyMasked}</span>
              )}
            </div>
            <Input
              id="dialog-llm-api-key"
              type="password"
              autoComplete="off"
              placeholder={hasApiKey ? apiKeyMasked : t(UI_TEXT.llmApiKeyPlaceholder)}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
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
                  {testResult.latencyMs}ms • {testResult.model || "-"}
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

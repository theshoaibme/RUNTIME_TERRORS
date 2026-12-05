import { useEffect, useState } from "react"
import { SettingsIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useTheme } from "@/components/theme-provider"
import { apiFetch } from "@/lib/api"
import { postBackendAction } from "@/lib/backend-sync"
import { toast } from "@/components/ui/toast"
import {
  THEME_COLORS,
  THEME_PRESETS,
  applyThemeColor,
  applyThemePreset,
  getSavedPresetId,
  getSavedThemeColorId,
} from "@/config/theme-presets"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

type FontKey = "inter" | "geist" | "system" | "serif" | "mono"
type FontSizeKey = "sm" | "md" | "lg"

const FONT_STORAGE_KEY = "chabagan-ops-font"
const FONT_SIZE_STORAGE_KEY = "chabagan-ops-font-size"

const FONT_STACKS: Record<FontKey, string> = {
  inter: "'Inter Variable', sans-serif",
  geist: "'Geist Variable', sans-serif",
  system: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  serif: "Georgia, 'Noto Serif Bengali', serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
}

const FONT_SIZES: Record<FontSizeKey, string> = {
  sm: "14px",
  md: "16px",
  lg: "18px",
}

interface SidebarSettingsDialogProps {
  degradedMode: boolean
  degradedModeLocked?: boolean
  onDegradedModeChange: (checked: boolean) => void
  canConfigureSystem?: boolean
  showBreadcrumb?: boolean
  onShowBreadcrumbChange?: (checked: boolean) => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
  showTrigger?: boolean
}

export function SidebarSettingsDialog({
  degradedMode,
  degradedModeLocked = false,
  onDegradedModeChange,
  canConfigureSystem = true,
  showBreadcrumb = false,
  onShowBreadcrumbChange,
  open,
  onOpenChange,
  showTrigger = true,
}: SidebarSettingsDialogProps) {
  const { t } = useLanguage()
  const { theme, setTheme } = useTheme()
  const [activePresetId, setActivePresetId] = useState<string>(() => getSavedPresetId())
  const [activeColorId, setActiveColorId] = useState<string>(() => getSavedThemeColorId())
  const [fontKey, setFontKey] = useState<FontKey>(() => {
    const saved = localStorage.getItem(FONT_STORAGE_KEY)
    return saved === "inter" || saved === "geist" || saved === "system" || saved === "serif" || saved === "mono"
      ? saved
      : "inter"
  })
  const [fontSizeKey, setFontSizeKey] = useState<FontSizeKey>(() => {
    const saved = localStorage.getItem(FONT_SIZE_STORAGE_KEY)
    return saved === "sm" || saved === "md" || saved === "lg" ? saved : "md"
  })
  const [llmEnabled, setLlmEnabled] = useState(false)
  const [llmBaseUrl, setLlmBaseUrl] = useState("")
  const [llmModel, setLlmModel] = useState("")
  const [llmApiKey, setLlmApiKey] = useState("")
  const [llmHasKey, setLlmHasKey] = useState(false)

  useEffect(() => {
    if (open === false) return
    try {
      localStorage.removeItem("chabagan-ops-llm-client")
    } catch {
      // ignore
    }
    void apiFetch<{ llm: { enabled: boolean; baseUrl: string; model: string; hasApiKey: boolean } }>(
      "/config/llm"
    )
      .then((res) => {
        if (res?.llm) {
          setLlmEnabled(res.llm.enabled)
          setLlmBaseUrl(res.llm.baseUrl)
          setLlmModel(res.llm.model)
          setLlmHasKey(res.llm.hasApiKey)
        }
      })
      .catch(() => {
        // backend offline
      })
  }, [open])

  const handleSaveLlm = async () => {
    try {
      const res = (await postBackendAction("/config/llm", "POST", {
        enabled: llmEnabled,
        baseUrl: llmBaseUrl.trim() || undefined,
        model: llmModel.trim() || undefined,
        apiKey: llmApiKey.trim() || undefined,
      })) as { llm: { enabled: boolean; baseUrl: string; model: string; hasApiKey: boolean } }
      setLlmHasKey(res.llm.hasApiKey)
      setLlmApiKey("")
      toast.add({ title: t(UI_TEXT.llmSavedToast), type: "success" })
    } catch (err) {
      toast.add({
        title: err instanceof Error ? err.message : t(UI_TEXT.aiTestFail),
        type: "error",
      })
    }
  }

  useEffect(() => {
    const stack = FONT_STACKS[fontKey]
    document.documentElement.style.setProperty("--font-sans", stack)
    document.body.style.fontFamily = stack
    localStorage.setItem(FONT_STORAGE_KEY, fontKey)
  }, [fontKey])

  useEffect(() => {
    const size = FONT_SIZES[fontSizeKey]
    document.documentElement.style.fontSize = size
    localStorage.setItem(FONT_SIZE_STORAGE_KEY, fontSizeKey)
  }, [fontSizeKey])

  const handleSelectPreset = (presetId: string) => {
    const applied = applyThemePreset(presetId)
    setActivePresetId(applied.id)
    const matchedFont = (Object.keys(FONT_STACKS) as FontKey[]).find(
      (k) => FONT_STACKS[k] === applied.fontSans
    )
    if (matchedFont) {
      setFontKey(matchedFont)
    }
  }

  const handleSelectColor = (colorId: string) => {
    const applied = applyThemeColor(colorId)
    setActiveColorId(applied.id)
  }

  const fontLabels: Record<FontKey, string> = {
    inter: t(UI_TEXT.fontInter),
    geist: t(UI_TEXT.fontGeist),
    system: t(UI_TEXT.fontSystem),
    serif: t(UI_TEXT.fontSerif),
    mono: t(UI_TEXT.fontMono),
  }

  const sizeLabels: Record<FontSizeKey, string> = {
    sm: t(UI_TEXT.fontSizeSmall),
    md: t(UI_TEXT.fontSizeMedium),
    lg: t(UI_TEXT.fontSizeLarge),
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {showTrigger && (
        <DialogTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t(UI_TEXT.settingsTitle)}
            />
          }
        >
          <SettingsIcon />
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t(UI_TEXT.settingsTitle)}</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="theme" className="pt-2">
          <TabsList className="w-full">
            <TabsTrigger value="theme">{t(UI_TEXT.settingsTabTheme)}</TabsTrigger>
            <TabsTrigger value="typography">{t(UI_TEXT.settingsTabTypography)}</TabsTrigger>
            <TabsTrigger value="preferences">{t(UI_TEXT.settingsTabWorkspace)}</TabsTrigger>
            {canConfigureSystem && (
              <TabsTrigger value="ai">{t(UI_TEXT.settingsTabAi)}</TabsTrigger>
            )}
          </TabsList>

          <div className="h-[310px] max-h-[65vh] overflow-y-auto pr-1">
          <TabsContent value="theme" className="flex flex-col gap-5 pt-3">
            {/* Extensible Theme Presets Selector */}
            <div className="flex flex-col gap-2.5">
              <Label>{t(UI_TEXT.themePresetLabel)}</Label>
              <div className="grid gap-3 sm:grid-cols-2">
                {THEME_PRESETS.map((preset) => {
                  const isSelected = activePresetId === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset.id)}
                      className={`flex flex-col gap-2 rounded-lg p-3.5 text-left transition-colors cursor-pointer ${
                        isSelected ? "bg-accent" : "bg-muted/50 hover:bg-muted"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{t(preset.name)}</span>
                        {isSelected && (
                          <Badge variant="default">{t(UI_TEXT.activePresetBadge)}</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 pt-1">
                        {preset.swatchColors.map((color, idx) => (
                          <span
                            key={idx}
                            className="h-4 w-4 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Theme Color & Mode */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label>{t(UI_TEXT.themeColorLabel)}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {THEME_COLORS.map((color) => {
                    const selected = activeColorId === color.id
                    return (
                      <Button
                        key={color.id}
                        type="button"
                        size="sm"
                        variant={selected ? "default" : "outline"}
                        onClick={() => handleSelectColor(color.id)}
                      >
                        {color.primary && (
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: color.primary }}
                          />
                        )}
                        {t(color.name)}
                      </Button>
                    )
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label>{t(UI_TEXT.themeModeLabel)}</Label>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={theme === "light" ? "default" : "outline"}
                    onClick={() => setTheme("light")}
                  >
                    {t(UI_TEXT.themeModeLight)}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={theme === "dark" ? "default" : "outline"}
                    onClick={() => setTheme("dark")}
                  >
                    {t(UI_TEXT.themeModeDark)}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={theme === "system" ? "default" : "outline"}
                    onClick={() => setTheme("system")}
                  >
                    {t(UI_TEXT.themeModeSystem)}
                  </Button>
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="typography" className="pt-3">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label>{t(UI_TEXT.fontFamilyLabel)}</Label>
                <Select
                  value={fontKey}
                  onValueChange={(val) => {
                    if (
                      val === "inter" ||
                      val === "geist" ||
                      val === "system" ||
                      val === "serif" ||
                      val === "mono"
                    ) {
                      setFontKey(val)
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue>{fontLabels[fontKey]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="inter">{fontLabels.inter}</SelectItem>
                    <SelectItem value="geist">{fontLabels.geist}</SelectItem>
                    <SelectItem value="system">{fontLabels.system}</SelectItem>
                    <SelectItem value="serif">{fontLabels.serif}</SelectItem>
                    <SelectItem value="mono">{fontLabels.mono}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-2">
                <Label>{t(UI_TEXT.fontSizeLabel)}</Label>
                <Select
                  value={fontSizeKey}
                  onValueChange={(val) => {
                    if (val === "sm" || val === "md" || val === "lg") {
                      setFontSizeKey(val)
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue>{sizeLabels[fontSizeKey]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sm">{sizeLabels.sm}</SelectItem>
                    <SelectItem value="md">{sizeLabels.md}</SelectItem>
                    <SelectItem value="lg">{sizeLabels.lg}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="preferences" className="flex flex-col gap-4 pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor="sidebar-degraded-mode" className="text-sm font-normal">
                  {t(UI_TEXT.degradedMode)}
                </Label>
                {degradedModeLocked && (
                  <span className="text-xs text-muted-foreground">
                    {t(UI_TEXT.degradedModeServerLocked)}
                  </span>
                )}
              </div>
              <Switch
                id="sidebar-degraded-mode"
                checked={degradedMode}
                disabled={degradedModeLocked}
                onCheckedChange={onDegradedModeChange}
              />
            </div>

            {onShowBreadcrumbChange && (
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="sidebar-show-breadcrumb" className="text-sm font-normal">
                  {t(UI_TEXT.showBreadcrumbLabel)}
                </Label>
                <Switch
                  id="sidebar-show-breadcrumb"
                  checked={showBreadcrumb}
                  onCheckedChange={onShowBreadcrumbChange}
                />
              </div>
            )}
          </TabsContent>

          {/* Client-Side Dynamic AI / LLM Configuration */}
          {canConfigureSystem && (
            <TabsContent value="ai" className="pt-3">
              <div className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Label>{t(UI_TEXT.llmConfigTitle)}</Label>
                    {llmHasKey && <Badge variant="secondary">{t(UI_TEXT.llmConfiguredBadge)}</Badge>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="sidebar-llm-enabled" className="text-xs font-normal">
                      {t(UI_TEXT.llmEnabledLabel)}
                    </Label>
                    <Switch
                      id="sidebar-llm-enabled"
                      checked={llmEnabled}
                      onCheckedChange={setLlmEnabled}
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="llm-base-url" className="text-xs">{t(UI_TEXT.llmBaseUrlLabel)}</Label>
                    <Input
                      id="llm-base-url"
                      value={llmBaseUrl}
                      onChange={(e) => setLlmBaseUrl(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="llm-model" className="text-xs">{t(UI_TEXT.llmModelLabel)}</Label>
                    <Input
                      id="llm-model"
                      value={llmModel}
                      onChange={(e) => setLlmModel(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <Label htmlFor="llm-api-key" className="text-xs">{t(UI_TEXT.llmApiKeyLabel)}</Label>
                    <Input
                      id="llm-api-key"
                      type="password"
                      placeholder={t(UI_TEXT.llmApiKeyPlaceholder)}
                      value={llmApiKey}
                      onChange={(e) => setLlmApiKey(e.target.value)}
                    />
                  </div>
                  <Button type="button" size="sm" onClick={() => void handleSaveLlm()}>
                    {t(UI_TEXT.llmSaveBtn)}
                  </Button>
                </div>
              </div>
            </TabsContent>
          )}
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

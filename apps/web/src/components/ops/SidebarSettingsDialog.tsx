import { useEffect, useState } from "react"
import { SettingsIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"

type FontKey = "geist" | "system" | "serif" | "mono"
type FontSizeKey = "sm" | "md" | "lg"

const FONT_STORAGE_KEY = "chabagan-ops-font"
const FONT_SIZE_STORAGE_KEY = "chabagan-ops-font-size"

const FONT_STACKS: Record<FontKey, string> = {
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
  onDegradedModeChange: (checked: boolean) => void
}

export function SidebarSettingsDialog({
  degradedMode,
  onDegradedModeChange,
}: SidebarSettingsDialogProps) {
  const { t } = useLanguage()
  const [fontKey, setFontKey] = useState<FontKey>(() => {
    const saved = localStorage.getItem(FONT_STORAGE_KEY)
    return saved === "geist" || saved === "system" || saved === "serif" || saved === "mono"
      ? saved
      : "geist"
  })
  const [fontSizeKey, setFontSizeKey] = useState<FontSizeKey>(() => {
    const saved = localStorage.getItem(FONT_SIZE_STORAGE_KEY)
    return saved === "sm" || saved === "md" || saved === "lg" ? saved : "md"
  })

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

  const fontLabels: Record<FontKey, string> = {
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
    <Dialog>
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(UI_TEXT.settingsTitle)}</DialogTitle>
          <DialogDescription>{t(UI_TEXT.settingsDesc)}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 pt-2">
          <div className="flex flex-col gap-2">
            <Label>{t(UI_TEXT.fontFamilyLabel)}</Label>
            <Select
              value={fontKey}
              onValueChange={(val) => {
                if (val === "geist" || val === "system" || val === "serif" || val === "mono") {
                  setFontKey(val)
                }
              }}
            >
              <SelectTrigger>
                <SelectValue>{fontLabels[fontKey]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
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

          <div className="flex items-center justify-between gap-2 pt-1">
            <Label htmlFor="sidebar-degraded-mode" className="text-sm font-normal">
              {t(UI_TEXT.degradedMode)}
            </Label>
            <Switch
              id="sidebar-degraded-mode"
              checked={degradedMode}
              onCheckedChange={onDegradedModeChange}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

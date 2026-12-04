export interface ThemePreset {
  id: string
  name: { bn: string; en: string }
  description: { bn: string; en: string }
  fontSans: string
  swatchColors: [string, string, string]
}

export interface ThemeColorOption {
  id: string
  name: { bn: string; en: string }
  primary: string
  primaryForeground: string
}

export const PRESET_STORAGE_KEY = "chabagan-ops-preset"
export const COLOR_STORAGE_KEY = "chabagan-ops-theme-color"
export const DEFAULT_PRESET_ID = "bKsHkLuy"

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "b6tOz2I0x",
    name: {
      bn: "বেস নোভা নিউট্রাল (b6tOz2I0x)",
      en: "Base Nova Neutral (b6tOz2I0x)",
    },
    description: {
      bn: "Geist ফন্ট ও শান্ত নিউট্রাল স্লেট কালার প্যালেট",
      en: "Geist typography with calm neutral slate palette",
    },
    fontSans: "'Geist Variable', sans-serif",
    swatchColors: [
      "oklch(0.228 0.013 107.4)",
      "oklch(0.966 0.005 106.5)",
      "oklch(0.58 0.031 107.3)",
    ],
  },
  {
    id: "bKsHkLuy",
    name: {
      bn: "ইন্টার ভায়োলেট (bKsHkLuy)",
      en: "Inter Violet (bKsHkLuy)",
    },
    description: {
      bn: "Inter ফন্ট, নরম কোণা ও ভায়োলেট প্রাইমারি অ্যাকসেন্ট",
      en: "Inter typography, softer radius, and violet primary accent",
    },
    fontSans: "'Inter Variable', sans-serif",
    swatchColors: [
      "oklch(0.496 0.265 301.924)",
      "oklch(0.967 0.001 286.375)",
      "oklch(0.558 0.288 302.321)",
    ],
  },
]

export const THEME_COLORS: ThemeColorOption[] = [
  {
    id: "preset",
    name: { bn: "প্রিসেট ডিফল্ট", en: "Preset Default" },
    primary: "",
    primaryForeground: "",
  },
  {
    id: "violet",
    name: { bn: "ভায়োলেট", en: "Violet" },
    primary: "oklch(0.496 0.265 301.924)",
    primaryForeground: "oklch(0.985 0 0)",
  },
  {
    id: "blue",
    name: { bn: "নীল", en: "Blue" },
    primary: "oklch(0.488 0.243 264.376)",
    primaryForeground: "oklch(0.985 0 0)",
  },
  {
    id: "emerald",
    name: { bn: "সবুজ", en: "Emerald" },
    primary: "oklch(0.508 0.16 162.48)",
    primaryForeground: "oklch(0.985 0 0)",
  },
  {
    id: "amber",
    name: { bn: "অ্যাম্বার", en: "Amber" },
    primary: "oklch(0.555 0.163 48.998)",
    primaryForeground: "oklch(0.985 0 0)",
  },
  {
    id: "rose",
    name: { bn: "রোজ", en: "Rose" },
    primary: "oklch(0.514 0.222 16.935)",
    primaryForeground: "oklch(0.985 0 0)",
  },
]

export function getSavedPresetId(): string {
  if (typeof window === "undefined") return DEFAULT_PRESET_ID
  const saved = window.localStorage.getItem(PRESET_STORAGE_KEY)
  return THEME_PRESETS.some((p) => p.id === saved) ? (saved as string) : DEFAULT_PRESET_ID
}

export function getSavedThemeColorId(): string {
  if (typeof window === "undefined") return "preset"
  const saved = window.localStorage.getItem(COLOR_STORAGE_KEY)
  return THEME_COLORS.some((c) => c.id === saved) ? (saved as string) : "preset"
}

export function applyThemePreset(presetId: string): ThemePreset {
  const preset = THEME_PRESETS.find((p) => p.id === presetId) ?? THEME_PRESETS[0]
  if (typeof document !== "undefined") {
    document.documentElement.dataset.preset = preset.id
    window.localStorage.setItem(PRESET_STORAGE_KEY, preset.id)
  }
  return preset
}

export function applyThemeColor(colorId: string): ThemeColorOption {
  const option = THEME_COLORS.find((c) => c.id === colorId) ?? THEME_COLORS[0]
  if (typeof document !== "undefined") {
    if (option.id === "preset" || !option.primary) {
      document.documentElement.style.removeProperty("--primary")
      document.documentElement.style.removeProperty("--primary-foreground")
      document.documentElement.style.removeProperty("--sidebar-primary")
      document.documentElement.style.removeProperty("--sidebar-primary-foreground")
      document.documentElement.style.removeProperty("--ring")
      document.documentElement.style.removeProperty("--sidebar-ring")
    } else {
      document.documentElement.style.setProperty("--primary", option.primary)
      document.documentElement.style.setProperty("--primary-foreground", option.primaryForeground)
      document.documentElement.style.setProperty("--sidebar-primary", option.primary)
      document.documentElement.style.setProperty("--sidebar-primary-foreground", option.primaryForeground)
      document.documentElement.style.setProperty("--ring", option.primary)
      document.documentElement.style.setProperty("--sidebar-ring", option.primary)
    }
    window.localStorage.setItem(COLOR_STORAGE_KEY, option.id)
  }
  return option
}

export function initThemePreset(): void {
  applyThemePreset(getSavedPresetId())
  applyThemeColor(getSavedThemeColorId())
}

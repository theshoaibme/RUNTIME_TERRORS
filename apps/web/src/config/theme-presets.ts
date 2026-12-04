export interface ThemePreset {
  id: string
  name: { bn: string; en: string }
  description: { bn: string; en: string }
  fontSans: string
  swatchColors: [string, string, string]
  lightVars: Record<string, string>
  darkVars: Record<string, string>
}

export const PRESET_STORAGE_KEY = "chabagan-ops-preset"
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
    lightVars: {
      "--font-sans": "'Geist Variable', sans-serif",
      "--background": "oklch(1 0 0)",
      "--foreground": "oklch(0.153 0.006 107.1)",
      "--card": "oklch(1 0 0)",
      "--card-foreground": "oklch(0.153 0.006 107.1)",
      "--popover": "oklch(1 0 0)",
      "--popover-foreground": "oklch(0.153 0.006 107.1)",
      "--primary": "oklch(0.228 0.013 107.4)",
      "--primary-foreground": "oklch(0.988 0.003 106.5)",
      "--secondary": "oklch(0.966 0.005 106.5)",
      "--secondary-foreground": "oklch(0.228 0.013 107.4)",
      "--muted": "oklch(0.966 0.005 106.5)",
      "--muted-foreground": "oklch(0.58 0.031 107.3)",
      "--accent": "oklch(0.966 0.005 106.5)",
      "--accent-foreground": "oklch(0.228 0.013 107.4)",
      "--destructive": "oklch(0.577 0.245 27.325)",
      "--border": "oklch(0.93 0.007 106.5)",
      "--input": "oklch(0.93 0.007 106.5)",
      "--ring": "oklch(0.737 0.021 106.9)",
      "--chart-1": "oklch(0.88 0.011 106.6)",
      "--chart-2": "oklch(0.58 0.031 107.3)",
      "--chart-3": "oklch(0.466 0.025 107.3)",
      "--chart-4": "oklch(0.394 0.023 107.4)",
      "--chart-5": "oklch(0.286 0.016 107.4)",
      "--radius": "0.625rem",
      "--sidebar": "oklch(0.988 0.003 106.5)",
      "--sidebar-foreground": "oklch(0.153 0.006 107.1)",
      "--sidebar-primary": "oklch(0.228 0.013 107.4)",
      "--sidebar-primary-foreground": "oklch(0.988 0.003 106.5)",
      "--sidebar-accent": "oklch(0.966 0.005 106.5)",
      "--sidebar-accent-foreground": "oklch(0.228 0.013 107.4)",
      "--sidebar-border": "oklch(0.93 0.007 106.5)",
      "--sidebar-ring": "oklch(0.737 0.021 106.9)",
    },
    darkVars: {
      "--font-sans": "'Geist Variable', sans-serif",
      "--background": "oklch(0.153 0.006 107.1)",
      "--foreground": "oklch(0.988 0.003 106.5)",
      "--card": "oklch(0.228 0.013 107.4)",
      "--card-foreground": "oklch(0.988 0.003 106.5)",
      "--popover": "oklch(0.228 0.013 107.4)",
      "--popover-foreground": "oklch(0.988 0.003 106.5)",
      "--primary": "oklch(0.93 0.007 106.5)",
      "--primary-foreground": "oklch(0.228 0.013 107.4)",
      "--sidebar": "oklch(0.228 0.013 107.4)",
      "--sidebar-foreground": "oklch(0.988 0.003 106.5)",
      "--sidebar-primary": "oklch(0.488 0.243 264.376)",
      "--sidebar-primary-foreground": "oklch(0.988 0.003 106.5)",
      "--sidebar-accent": "oklch(0.286 0.016 107.4)",
      "--sidebar-accent-foreground": "oklch(0.988 0.003 106.5)",
      "--sidebar-border": "oklch(1 0 0 / 10%)",
      "--sidebar-ring": "oklch(0.58 0.031 107.3)",
    },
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
    lightVars: {
      "--font-sans": "'Inter Variable', sans-serif",
      "--background": "oklch(1 0 0)",
      "--foreground": "oklch(0.147 0.004 49.25)",
      "--card": "oklch(1 0 0)",
      "--card-foreground": "oklch(0.147 0.004 49.25)",
      "--popover": "oklch(1 0 0)",
      "--popover-foreground": "oklch(0.147 0.004 49.25)",
      "--primary": "oklch(0.496 0.265 301.924)",
      "--primary-foreground": "oklch(0.977 0.014 308.299)",
      "--secondary": "oklch(0.967 0.001 286.375)",
      "--secondary-foreground": "oklch(0.21 0.006 285.885)",
      "--muted": "oklch(0.97 0.001 106.424)",
      "--muted-foreground": "oklch(0.553 0.013 58.071)",
      "--accent": "oklch(0.97 0.001 106.424)",
      "--accent-foreground": "oklch(0.216 0.006 56.043)",
      "--destructive": "oklch(0.577 0.245 27.325)",
      "--border": "oklch(0.923 0.003 48.717)",
      "--input": "oklch(0.923 0.003 48.717)",
      "--ring": "oklch(0.709 0.01 56.259)",
      "--chart-1": "oklch(0.869 0.005 56.366)",
      "--chart-2": "oklch(0.553 0.013 58.071)",
      "--chart-3": "oklch(0.444 0.011 73.639)",
      "--chart-4": "oklch(0.374 0.01 67.558)",
      "--chart-5": "oklch(0.268 0.007 34.298)",
      "--radius": "0.875rem",
      "--sidebar": "oklch(0.985 0.001 106.423)",
      "--sidebar-foreground": "oklch(0.147 0.004 49.25)",
      "--sidebar-primary": "oklch(0.558 0.288 302.321)",
      "--sidebar-primary-foreground": "oklch(0.977 0.014 308.299)",
      "--sidebar-accent": "oklch(0.97 0.001 106.424)",
      "--sidebar-accent-foreground": "oklch(0.216 0.006 56.043)",
      "--sidebar-border": "oklch(0.923 0.003 48.717)",
      "--sidebar-ring": "oklch(0.709 0.01 56.259)",
    },
    darkVars: {
      "--font-sans": "'Inter Variable', sans-serif",
      "--sidebar": "oklch(0.216 0.006 56.043)",
      "--sidebar-foreground": "oklch(0.985 0.001 106.423)",
      "--sidebar-primary": "oklch(0.627 0.265 303.9)",
      "--sidebar-primary-foreground": "oklch(0.977 0.014 308.299)",
      "--sidebar-accent": "oklch(0.268 0.007 34.298)",
      "--sidebar-accent-foreground": "oklch(0.985 0.001 106.423)",
      "--sidebar-border": "oklch(1 0 0 / 10%)",
      "--sidebar-ring": "oklch(0.553 0.013 58.071)",
    },
  },
]

export function getSavedPresetId(): string {
  if (typeof window === "undefined") return DEFAULT_PRESET_ID
  const saved = window.localStorage.getItem(PRESET_STORAGE_KEY)
  return THEME_PRESETS.some((p) => p.id === saved) ? (saved as string) : DEFAULT_PRESET_ID
}

export function applyThemePreset(presetId: string): ThemePreset {
  const preset = THEME_PRESETS.find((p) => p.id === presetId) ?? THEME_PRESETS[0]
  if (typeof document !== "undefined") {
    const isDark = document.documentElement.classList.contains("dark")
    const vars = isDark ? { ...preset.lightVars, ...preset.darkVars } : preset.lightVars
    for (const [key, value] of Object.entries(vars)) {
      document.documentElement.style.setProperty(key, value)
    }
    document.documentElement.dataset.preset = preset.id
    window.localStorage.setItem(PRESET_STORAGE_KEY, preset.id)
  }
  return preset
}

export function initThemePreset(): void {
  applyThemePreset(getSavedPresetId())
}

/** Map draw.io palette colors onto dual-mode diagram CSS tokens. */

function parseHex(hex: string): { r: number; g: number; b: number } | null {
  const raw = hex.replace("#", "").trim()
  if (raw.length === 3) {
    return {
      r: Number.parseInt(raw[0]! + raw[0]!, 16),
      g: Number.parseInt(raw[1]! + raw[1]!, 16),
      b: Number.parseInt(raw[2]! + raw[2]!, 16),
    }
  }
  if (raw.length !== 6) return null
  return {
    r: Number.parseInt(raw.slice(0, 2), 16),
    g: Number.parseInt(raw.slice(2, 4), 16),
    b: Number.parseInt(raw.slice(4, 6), 16),
  }
}

function luminance(hex: string): number {
  const rgb = parseHex(hex)
  if (!rgb) return 0.5
  return (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255
}

function hue(hex: string): number {
  const rgb = parseHex(hex)
  if (!rgb) return 0
  const r = rgb.r / 255
  const g = rgb.g / 255
  const b = rgb.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (d === 0) return 0
  let h = 0
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  h *= 60
  if (h < 0) h += 360
  return h
}

function saturation(hex: string): number {
  const rgb = parseHex(hex)
  if (!rgb) return 0
  const r = rgb.r / 255
  const g = rgb.g / 255
  const b = rgb.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return 0
  return (max - min) / (1 - Math.abs(2 * l - 1))
}

type AccentFamily = "primary" | "info" | "success" | "warn" | "danger" | "neutral"

function classifyHue(h: number): AccentFamily {
  if (h >= 250 && h <= 330) return "primary" // violet / purple
  if (h >= 190 && h < 250) return "info" // blue / cyan
  if (h >= 90 && h <= 160) return "success" // green
  if (h >= 25 && h < 90) return "warn" // amber / orange
  if (h < 25 || h > 340) return "danger" // red
  return "neutral"
}

const FILL: Record<Exclude<AccentFamily, "neutral">, string> = {
  primary: "var(--diagram-fill-primary)",
  info: "var(--diagram-fill-info)",
  success: "var(--diagram-fill-success)",
  warn: "var(--diagram-fill-warn)",
  danger: "var(--diagram-fill-danger)",
}

const FILL_SOFT: Record<Exclude<AccentFamily, "neutral">, string> = {
  primary: "var(--diagram-fill-primary-soft)",
  info: "var(--diagram-fill-info)",
  success: "var(--diagram-fill-success)",
  warn: "var(--diagram-fill-warn)",
  danger: "var(--diagram-fill-danger)",
}

const STROKE: Record<Exclude<AccentFamily, "neutral">, string> = {
  primary: "var(--diagram-stroke-primary)",
  info: "var(--diagram-stroke-info)",
  success: "var(--diagram-stroke-success)",
  warn: "var(--diagram-stroke-warn)",
  danger: "var(--diagram-stroke-danger)",
}

export type ThemedPaint = {
  fill: string
  stroke: string
  text: string
}

/**
 * Remap draw.io hex paints to dual-mode diagram tokens (readable in light + dark).
 */
export function themePaint(input: {
  fillColor?: string
  strokeColor?: string
  fontColor?: string
  isText?: boolean
  isSwimlane?: boolean
  isEdge?: boolean
}): ThemedPaint {
  const fillRaw = input.fillColor
  const strokeRaw = input.strokeColor
  const fontRaw = input.fontColor

  if (input.isText) {
    const lum = fontRaw ? luminance(fontRaw) : 0.2
    return {
      fill: "transparent",
      stroke: "transparent",
      // Original diagrams use slate ink on white — map light slate → muted, dark → ink
      text: lum > 0.45 ? "var(--diagram-ink-muted)" : "var(--diagram-ink)",
    }
  }

  if (input.isEdge) {
    const s = strokeRaw && strokeRaw !== "none" && strokeRaw !== "transparent" ? strokeRaw : null
    if (!s) {
      return {
        fill: "transparent",
        stroke: "var(--diagram-edge)",
        text: "var(--diagram-ink-muted)",
      }
    }
    const family = classifyHue(hue(s))
    const stroke =
      family === "neutral" ? "var(--diagram-edge)" : STROKE[family]
    return { fill: "transparent", stroke, text: stroke }
  }

  const hasFill = Boolean(fillRaw && fillRaw !== "none" && fillRaw !== "transparent")
  const hasStroke = Boolean(
    strokeRaw && strokeRaw !== "none" && strokeRaw !== "transparent"
  )

  if (!hasFill) {
    return {
      fill: "transparent",
      stroke: hasStroke ? "var(--diagram-line)" : "transparent",
      text: "var(--diagram-ink)",
    }
  }

  const fillLum = luminance(fillRaw!)
  const fillSat = saturation(fillRaw!)
  const fillFamily = classifyHue(hue(fillRaw!))

  let fill = "var(--diagram-surface)"
  let stroke = "var(--diagram-line)"
  const text = "var(--diagram-ink)"

  if (fillLum > 0.9 && fillSat < 0.12) {
    fill = "var(--diagram-surface)"
    stroke = "var(--diagram-line)"
  } else if (fillSat < 0.12) {
    fill = "var(--diagram-surface-muted)"
    stroke = "var(--diagram-line)"
  } else if (fillFamily !== "neutral") {
    fill = input.isSwimlane ? FILL_SOFT[fillFamily] : FILL[fillFamily]
    stroke = STROKE[fillFamily]
  } else {
    fill = "var(--diagram-fill-primary-soft)"
    stroke = "var(--diagram-line)"
  }

  if (hasStroke) {
    const strokeFamily = classifyHue(hue(strokeRaw!))
    if (strokeFamily !== "neutral") {
      stroke = STROKE[strokeFamily]
    } else if (saturation(strokeRaw!) < 0.15) {
      stroke = "var(--diagram-line)"
    }
  }

  return { fill, stroke, text }
}

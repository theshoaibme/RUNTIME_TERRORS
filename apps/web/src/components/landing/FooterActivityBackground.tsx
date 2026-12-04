/**
 * Footer activity honeycomb: flat-top hexes (constant shape), flush bottom row,
 * corner fade toward copy. Slightly smaller cells.
 */
import type { CSSProperties } from "react"

const COLS = 64
const ROWS = 18
/** Outer radius — a touch smaller; shape stays hex only. */
const R = 7.25
/** Flat-top honeycomb spacing (edge-sharing, no gaps). */
const DX = 1.5 * R
const DY = Math.sqrt(3) * R

const GREEN_LEVELS = [
  "color-mix(in oklch, var(--muted-foreground) 10%, transparent)",
  "color-mix(in oklch, oklch(0.84 0.13 150) 50%, transparent)",
  "color-mix(in oklch, oklch(0.7 0.16 145) 70%, transparent)",
  "color-mix(in oklch, oklch(0.56 0.16 145) 88%, transparent)",
  "oklch(0.46 0.15 145)",
] as const

function hash(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

function levelFor(col: number, row: number): number {
  const bottom = row / Math.max(ROWS - 1, 1)
  const rightBias = col / Math.max(COLS - 1, 1)
  const blob =
    0.5 * hash(col * 0.17 + row * 0.31 + 2) +
    0.5 * hash(col * 0.09 + row * 0.21 + 5)
  const score = bottom * 0.35 + rightBias * 0.2 + blob * 0.55
  if (score < 0.28) return 0
  if (score < 0.44) return 1
  if (score < 0.6) return 2
  if (score < 0.76) return 3
  return 4
}

/**
 * Tall corner wedges; bottom-most row always fully visible so the base stays solid.
 */
function visibilityFor(col: number, row: number): number {
  const x = col / Math.max(COLS - 1, 1)
  const y = row / Math.max(ROWS - 1, 1)

  // Lock the bottom row (and half of the one above) at full opacity
  if (row >= ROWS - 1) return 1
  if (row >= ROWS - 2) return Math.max(0.85, y)

  const distLeft = x
  const distRight = 1 - x
  const leftWedge = Math.max(0, y * 1.05 - distLeft * 0.85)
  const rightWedge = Math.max(0, y * 1.15 - distRight * 0.55) * 1.2
  const wedge = Math.max(leftWedge, rightWedge)

  const textBand = Math.max(0, 1 - Math.abs(x - 0.32) / 0.38)
  const underCopy = textBand * (1 - y) * 0.75
  const soft = Math.min(1, wedge * 1.35) * (1 - underCopy)

  return Math.max(0, Math.min(1, soft))
}

/** Flat-top hexagon — bottom edge of a row is a straight line (no zig-zag gaps). */
function hexPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = []
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI / 180) * (60 * i)
    pts.push(`${cx + radius * Math.cos(a)},${cy + radius * Math.sin(a)}`)
  }
  return pts.join(" ")
}

type Cell = {
  id: string
  x: number
  y: number
  level: number
  visibility: number
  delay: number
  duration: number
}

const CELLS: Cell[] = Array.from({ length: COLS * ROWS }, (_, index) => {
  const col = index % COLS
  const row = Math.floor(index / COLS)
  const odd = col % 2 === 1
  const visibility = visibilityFor(col, row)
  // Bottom row: never look empty — bump near-invisible fills up one step
  const rawLevel = levelFor(col, row)
  const level =
    row >= ROWS - 1 ? Math.max(rawLevel, 1) : rawLevel

  return {
    id: `${col}-${row}`,
    x: col * DX + R,
    y: row * DY + (odd ? DY / 2 : 0) + R,
    level,
    visibility,
    delay: hash(col * 5 + row * 11) * 4.2,
    duration: 2.2 + hash(col * 17 + row * 3) * 2.8,
  }
}).filter((cell) => cell.visibility > 0.04)

export function FooterActivityBackground() {
  const width = (COLS - 1) * DX + 2 * R
  // Include odd-column vertical offset + flat bottom edge
  const height = (ROWS - 1) * DY + DY / 2 + 2 * R

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="absolute inset-x-0 bottom-0 h-[min(100%,22rem)] w-full opacity-95 dark:opacity-85"
        preserveAspectRatio="xMidYMax slice"
      >
        {CELLS.map((cell) => {
          const isBaseRow = cell.visibility >= 0.99
          return (
            <polygon
              key={cell.id}
              points={hexPoints(cell.x, cell.y, R)}
              fill={GREEN_LEVELS[cell.level]}
              className={
                isBaseRow
                  ? undefined
                  : "animate-[footer-cell-glow_var(--glow-duration)_ease-in-out_infinite]"
              }
              style={
                {
                  ["--glow-duration"]: `${cell.duration}s`,
                  ["--glow-base"]: String(cell.visibility),
                  animationDelay: `${cell.delay}s`,
                  opacity: isBaseRow ? 1 : undefined,
                } as CSSProperties
              }
            />
          )
        })}
      </svg>
    </div>
  )
}

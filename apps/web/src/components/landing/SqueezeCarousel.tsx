/**
 * Adapted from 21st.dev Squeeze Carousel (yura/carousel-squeeze)
 * https://21st.dev/yura/carousel-squeeze
 * Theme tokens, lucide controls, and screenshot-friendly object framing.
 */
import {
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"

export type SqueezeSlide = {
  id?: string | number
  title: string
  description?: string
  image?: string
  imageAlt?: string
  background?: string
  overlay?: ReactNode
}

type Size = number | string

const size = (value: Size) => (typeof value === "number" ? `${value}px` : value)

const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value))

/** The open panel stays exactly at the screenshot ratio; only the peeking columns flex. */
const SHARES = [0, 0.55, 0.3, 0.15]
const STRETCHED = [0, 0.65, 0.4, 0.25]
const SQUEEZED = [0, 0.5, 0.25, 0.1]
const SCREENSHOT_RATIO = "16 / 10"

type Card = { key: number; slide: number }

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)")
    const read = () => setReduced(query.matches)
    read()
    query.addEventListener("change", read)
    return () => query.removeEventListener("change", read)
  }, [])

  return reduced
}

export type SqueezeCarouselProps = {
  slides: SqueezeSlide[]
  defaultIndex?: number
  onIndexChange?: (index: number) => void
  height?: Size
  slatWidth?: Size
  slatGap?: Size
  gap?: Size
  radius?: Size
  duration?: number
  hoverGrow?: boolean
  autoplay?: boolean
  interval?: number
  controls?: boolean
  label?: string
  prevLabel?: string
  nextLabel?: string
  panelClassName?: string
} & Omit<ComponentProps<"div">, "onSelect">

export function SqueezeCarousel({
  slides,
  defaultIndex = 0,
  onIndexChange,
  height = "clamp(220px, 42cqi, 420px)",
  slatWidth = 10,
  slatGap = 8,
  gap = 16,
  radius = 16,
  duration = 900,
  hoverGrow = true,
  autoplay = true,
  interval = 5500,
  controls = true,
  label = "Featured",
  prevLabel = "Previous",
  nextLabel = "Next",
  panelClassName,
  className,
  style,
  ...props
}: SqueezeCarouselProps) {
  const count = slides.length
  const wrap = (i: number) => ((i % count) + count) % count

  const slats = clamp(count - 4, 1, 3)
  const visible = 4 + slats

  const reduced = useReducedMotion()
  const ms = reduced ? 0 : duration

  const ids = useId()
  const seed = useRef(0)

  const window0 = () =>
    Array.from({ length: visible }, (_, p) => ({
      key: seed.current++,
      slide: wrap(defaultIndex + p),
    }))

  const [cards, setCards] = useState<Card[]>(window0)
  const [column, setColumn] = useState(0)
  const columnRef = useRef(0)
  const forward = useRef(true)
  const [slid, setSlid] = useState(0)
  const [still, setStill] = useState(false)
  const [hover, setHover] = useState(-1)

  const open = cards[-column]?.slide ?? defaultIndex
  const timers = useRef<number[]>([])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const settle = useCallback(() => {
    setCards((strip) =>
      forward.current ? strip.slice(-visible) : strip.slice(0, visible),
    )
    columnRef.current = 0
    setColumn(0)
    setSlid(0)
    setStill(true)
  }, [visible])

  useLayoutEffect(() => {
    if (!still) return
    const id = requestAnimationFrame(() => setStill(false))
    return () => cancelAnimationFrame(id)
  }, [still])

  const step = useCallback(
    (by: number) => {
      if (count < 2 || by === 0) return

      timers.current.forEach(clearTimeout)
      timers.current = []
      forward.current = by > 0

      if (by > 0) {
        setCards((strip) => [
          ...strip,
          ...Array.from({ length: by }, (_, k) => ({
            key: seed.current++,
            slide: wrap(strip[strip.length - 1].slide + 1 + k),
          })),
        ])
        columnRef.current -= by
        setColumn(columnRef.current)
        setSlid((s) => s - by)
      } else {
        setCards((strip) => [
          ...Array.from({ length: -by }, (_, k) => ({
            key: seed.current++,
            slide: wrap(strip[0].slide - (-by - k)),
          })),
          ...strip,
        ])
        setSlid((s) => s + by)
        setStill(true)
        timers.current.push(window.setTimeout(() => setSlid(0), 0))
      }

      timers.current.push(window.setTimeout(settle, ms + 20))
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [count, ms, settle],
  )

  useEffect(() => {
    onIndexChange?.(open)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (!autoplay || paused || reduced || count < 2) return
    const timer = window.setTimeout(() => step(1), interval)
    return () => clearTimeout(timer)
  }, [autoplay, paused, reduced, count, open, interval, step])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number | undefined> = {
      ArrowRight: 1,
      ArrowLeft: -1,
    }
    const by = moves[event.key]
    if (by === undefined) return
    event.preventDefault()
    step(by)
  }

  if (!count) return null

  const slat = size(slatWidth)
  const shares = hoverGrow && hover >= 1 && hover <= 3 && !reduced ? null : SHARES

  const shareOf = (col: number) => {
    if (shares) return SHARES[col]
    return hover === col ? STRETCHED[col] : SQUEEZED[col]
  }

  const widthOf = (col: number) => {
    if (col < 0 || col > 3) return slat
    if (col === 0) return `calc(var(--sq-hero) + var(--sq-room) * ${shareOf(0)})`
    return `calc(var(--sq-room) * ${shareOf(col)})`
  }

  const vars = {
    "--sq-h": size(height),
    "--sq-gap": size(gap),
    "--sq-slat-gap": size(slatGap),
    "--sq-radius": size(radius),
    "--sq-ms": `${ms}ms`,
    "--sq-ease": "cubic-bezier(0.22, 1, 0.36, 1)",
    "--sq-hero": `calc(var(--sq-h) * ${SCREENSHOT_RATIO})`,
    "--sq-room": `calc(100cqi - var(--sq-hero) - ${slats} * var(--sq-slat-gap) - 3 * var(--sq-gap) - ${slats} * ${slat})`,
  } as CSSProperties

  const move = `translateX(calc(${slid} * (${slat} + var(--sq-gap))))`

  return (
    <div
      className={cn("flex w-full flex-col gap-4", className)}
      style={{
        containerType: "inline-size",
        ...vars,
        ...style,
      }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => {
        setPaused(false)
        setHover(-1)
      }}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      {...props}
    >
      {controls && count > 1 && (
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            aria-label={prevLabel}
            onClick={() => step(-1)}
          >
            <ChevronLeftIcon className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            aria-label={nextLabel}
            onClick={() => step(1)}
          >
            <ChevronRightIcon className="size-4" />
          </Button>
        </div>
      )}

      <div className="w-full overflow-hidden" style={{ height: "var(--sq-h)" }}>
        <div
          role="tablist"
          aria-label={label}
          aria-orientation="horizontal"
          onKeyDown={onKeyDown}
          className="flex h-full w-max"
          style={{
            transform: move,
            transition: still ? "none" : `transform var(--sq-ms) var(--sq-ease)`,
          }}
        >
          {cards.map((card, place) => {
            const col = place + column
            const slide = slides[card.slide]
            const front = col === 0

            return (
              <button
                key={card.key}
                type="button"
                role="tab"
                id={`${ids}-tab-${card.key}`}
                aria-selected={front}
                aria-controls={`${ids}-panel`}
                aria-label={slide.title}
                tabIndex={front ? 0 : -1}
                onMouseMove={() => hoverGrow && setHover(col)}
                onClick={() => col > 0 && step(col)}
                className={cn(
                  "relative isolate h-full shrink-0 cursor-pointer overflow-hidden bg-muted p-0 ring-1 ring-foreground/10",
                  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  panelClassName,
                )}
                style={{
                  width: widthOf(col),
                  marginLeft:
                    place === 0
                      ? 0
                      : col < 4
                        ? "var(--sq-gap)"
                        : "var(--sq-slat-gap)",
                  borderRadius: `min(var(--sq-radius), calc(${widthOf(col)} / 2))`,
                  transitionProperty: "width, margin-left",
                  transitionDuration: still ? "0s" : "var(--sq-ms)",
                  transitionTimingFunction: "var(--sq-ease)",
                }}
              >
                <Picture slide={slide} />

                {slide.overlay && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end p-4 pt-16"
                    style={{
                      opacity: front ? 1 : 0,
                      transition: `opacity var(--sq-ms) var(--sq-ease)`,
                      backgroundImage:
                        "linear-gradient(to top, rgb(0 0 0 / 0.5), transparent)",
                    }}
                  >
                    {slide.overlay}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div
        id={`${ids}-panel`}
        role="tabpanel"
        aria-live="polite"
        className="grid"
      >
        {slides.map((slide, i) => {
          const shown = i === open

          return (
            <div
              key={slide.id ?? i}
              aria-hidden={!shown}
              className="col-start-1 row-start-1 flex flex-col gap-1"
              style={{
                opacity: shown ? 1 : 0,
                visibility: shown ? "visible" : "hidden",
                pointerEvents: shown ? "auto" : "none",
                transition: `opacity var(--sq-ms) var(--sq-ease), visibility var(--sq-ms)`,
              }}
            >
              <p className="max-w-3xl text-balance text-sm leading-relaxed md:text-base">
                <span className="font-medium text-foreground">{slide.title}</span>{" "}
                {slide.description && (
                  <span className="text-muted-foreground">{slide.description}</span>
                )}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Picture({ slide }: { slide: SqueezeSlide }) {
  const box = {
    width: "var(--sq-hero)",
    minWidth: "100%",
  } as const

  if (slide.image) {
    return (
      <img
        src={slide.image}
        alt={slide.imageAlt ?? ""}
        draggable={false}
        className="absolute inset-y-0 left-1/2 h-full max-w-none -translate-x-1/2 object-cover object-top"
        style={box}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className="absolute inset-y-0 left-1/2 -translate-x-1/2"
      style={{ background: slide.background, ...box }}
    />
  )
}

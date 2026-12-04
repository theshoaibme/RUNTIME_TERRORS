import * as React from "react"
import { cn } from "cn"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"

export interface TourRect {
  top: number
  left: number
  width: number
  height: number
  borderRadius: string
}

interface TourContextValue {
  open: boolean
  targetId: string | null
  targetRect: TourRect | null
  stepIndex: number
  totalSteps: number
  onNext?: () => void
  onPrev?: () => void
  onClose?: () => void
}

const TourContext = React.createContext<TourContextValue | null>(null)

function useTour() {
  const ctx = React.useContext(TourContext)
  if (!ctx) {
    throw new Error("Tour components must be used inside <TourRoot>")
  }
  return ctx
}

interface TourRootProps {
  open: boolean
  targetId: string | null
  stepIndex: number
  totalSteps: number
  padding?: number
  onNext?: () => void
  onPrev?: () => void
  onClose?: () => void
  children: React.ReactNode
}

function TourRoot({
  open,
  targetId,
  stepIndex,
  totalSteps,
  padding = 6,
  onNext,
  onPrev,
  onClose,
  children,
}: TourRootProps) {
  const [targetRect, setTargetRect] = React.useState<TourRect | null>(null)
  const rafRef = React.useRef<number>(0)

  const measure = React.useCallback(() => {
    if (!open || !targetId) {
      setTargetRect(null)
      return
    }
    const el = document.querySelector(`[data-tour="${targetId}"]`) as HTMLElement | null
    if (!el) {
      setTargetRect(null)
      return
    }
    const r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) {
      setTargetRect(null)
      return
    }
    const readRadius = (node: Element | null): number => {
      if (!node) return 0
      const parsed = Number.parseFloat(window.getComputedStyle(node).borderRadius || "0")
      return Number.isFinite(parsed) ? parsed : 0
    }
    const baseRadius = readRadius(el) || readRadius(el.firstElementChild) || 12
    setTargetRect({
      top: Math.max(4, r.top - padding),
      left: Math.max(4, r.left - padding),
      width: r.width + padding * 2,
      height: r.height + padding * 2,
      borderRadius: `${Math.round(baseRadius + padding / 2)}px`,
    })
  }, [open, targetId, padding])

  const scheduleMeasure = React.useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(measure)
  }, [measure])

  React.useEffect(() => {
    if (!open || !targetId) {
      setTargetRect(null)
      return
    }

    let ro: ResizeObserver | null = null
    const el = document.querySelector(`[data-tour="${targetId}"]`) as HTMLElement | null

    if (el) {
      const r = el.getBoundingClientRect()
      const comfortablyVisible = r.top >= 64 && r.bottom <= window.innerHeight - 24
      if (!comfortablyVisible) {
        el.scrollIntoView({ behavior: "smooth", block: "center" })
      }
      ro = new ResizeObserver(scheduleMeasure)
      ro.observe(el)
    }

    scheduleMeasure()
    const settleTimer = window.setTimeout(scheduleMeasure, 220)
    window.addEventListener("scroll", scheduleMeasure, { passive: true, capture: true })
    window.addEventListener("resize", scheduleMeasure, { passive: true })

    return () => {
      cancelAnimationFrame(rafRef.current)
      window.clearTimeout(settleTimer)
      ro?.disconnect()
      window.removeEventListener("scroll", scheduleMeasure, true)
      window.removeEventListener("resize", scheduleMeasure)
    }
  }, [open, targetId, scheduleMeasure])

  // Keyboard navigation: Escape to close, ArrowRight / ArrowLeft to step
  React.useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.()
      else if (e.key === "ArrowRight") onNext?.()
      else if (e.key === "ArrowLeft") onPrev?.()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [open, onClose, onNext, onPrev])

  const value = React.useMemo<TourContextValue>(
    () => ({ open, targetId, targetRect, stepIndex, totalSteps, onNext, onPrev, onClose }),
    [open, targetId, targetRect, stepIndex, totalSteps, onNext, onPrev, onClose]
  )

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>
}

function TourTarget({
  tourId,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & { tourId: string }) {
  return (
    <div
      data-slot="tour-target"
      data-tour={tourId}
      className={cn(className)}
      {...props}
    >
      {children}
    </div>
  )
}

function TourSpotlight({ className, ...props }: React.ComponentProps<"div">) {
  const { open, targetRect } = useTour()
  const [entered, setEntered] = React.useState(false)

  React.useEffect(() => {
    if (!open) {
      setEntered(false)
      return
    }
    const id = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(id)
  }, [open])

  if (!open) return null

  if (!targetRect) {
    return (
      <div
        data-slot="tour-spotlight"
        aria-hidden="true"
        className={cn(
          "pointer-events-none fixed inset-0 z-40 bg-black/50 transition-opacity duration-200",
          entered ? "opacity-100" : "opacity-0",
          className
        )}
        {...props}
      />
    )
  }

  return (
    <div
      data-slot="tour-spotlight"
      data-tour-spotlight="active"
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed z-40 border-2 border-primary ring-4 ring-primary/25 transition-[top,left,width,height,border-radius,opacity] duration-300 ease-out",
        entered ? "opacity-100" : "opacity-0",
        className
      )}
      style={{
        top: targetRect.top,
        left: targetRect.left,
        width: targetRect.width,
        height: targetRect.height,
        borderRadius: targetRect.borderRadius,
        boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.52)",
      }}
      {...props}
    />
  )
}

function computeAnchoredPosition(targetRect: TourRect | null) {
  if (typeof window === "undefined") {
    return { top: 96, left: 24, width: 360 }
  }
  const vw = window.innerWidth
  const vh = window.innerHeight
  const width = Math.min(384, vw - 24)
  const estHeight = 250
  const gap = 14

  if (!targetRect) {
    return {
      top: Math.max(24, (vh - estHeight) / 2),
      left: Math.max(12, (vw - width) / 2),
      width,
    }
  }

  const spaceBelow = vh - (targetRect.top + targetRect.height)
  const spaceAbove = targetRect.top
  const spaceRight = vw - (targetRect.left + targetRect.width)
  const spaceLeft = targetRect.left

  let top = 24
  let left = Math.max(12, Math.min(vw - width - 12, targetRect.left))

  if (spaceBelow >= estHeight + gap) {
    top = targetRect.top + targetRect.height + gap
  } else if (spaceAbove >= estHeight + gap) {
    top = targetRect.top - estHeight - gap
  } else if (spaceRight >= width + gap) {
    left = targetRect.left + targetRect.width + gap
    top = Math.max(12, Math.min(vh - estHeight - 12, targetRect.top))
  } else if (spaceLeft >= width + gap) {
    left = targetRect.left - width - gap
    top = Math.max(12, Math.min(vh - estHeight - 12, targetRect.top))
  } else {
    top = Math.max(12, vh - estHeight - 16)
  }

  return { top, left, width }
}

function TourCard({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const { open, targetRect } = useTour()
  const [entered, setEntered] = React.useState(false)

  React.useEffect(() => {
    if (!open) {
      setEntered(false)
      return
    }
    const id = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(id)
  }, [open])

  if (!open) return null

  const pos = computeAnchoredPosition(targetRect)

  return (
    <div
      data-slot="tour-card"
      data-tour-card="active"
      role="dialog"
      className={cn(
        "fixed z-50 transition-[top,left,opacity,transform] duration-300 ease-out",
        entered ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
        className
      )}
      style={{
        top: pos.top,
        left: pos.left,
        width: pos.width,
      }}
      {...props}
    >
      <Card className="border border-primary/30">{children}</Card>
    </div>
  )
}

function TourHeader({ className, ...props }: React.ComponentProps<typeof CardHeader>) {
  return <CardHeader data-slot="tour-header" className={cn("pb-2", className)} {...props} />
}

function TourContent({ className, ...props }: React.ComponentProps<typeof CardContent>) {
  return <CardContent data-slot="tour-content" className={cn("pb-3", className)} {...props} />
}

function TourFooter({ className, ...props }: React.ComponentProps<typeof CardFooter>) {
  return (
    <CardFooter
      data-slot="tour-footer"
      className={cn("flex flex-wrap items-center justify-between gap-2", className)}
      {...props}
    />
  )
}

function TourProgress({ className }: { className?: string }) {
  const { stepIndex, totalSteps } = useTour()
  const pct = totalSteps > 0 ? ((stepIndex + 1) / totalSteps) * 100 : 100
  return <Progress data-slot="tour-progress" value={pct} className={cn("h-1.5", className)} />
}

export {
  TourRoot,
  TourTarget,
  TourSpotlight,
  TourCard,
  TourHeader,
  TourContent,
  TourFooter,
  TourProgress,
  useTour,
}

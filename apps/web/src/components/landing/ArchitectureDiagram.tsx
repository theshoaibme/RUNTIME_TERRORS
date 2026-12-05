import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import { MinusIcon, PlusIcon, RotateCcwIcon } from "lucide-react"
import {
  ARCHITECTURE_VIEWS,
  type ArchitectureView,
} from "@/components/landing/architecture-data"
import { DrawioSvg } from "@/components/landing/DrawioSvg"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const ZOOM_MIN = 0.5
const ZOOM_MAX = 3
const ZOOM_STEP = 0.25

function clampZoom(value: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value * 100) / 100))
}

function FullViewBody({ view }: { view: ArchitectureView }) {
  const { t } = useLanguage()
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const viewportRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef({
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  })

  // Reset the viewport when the view changes (adjust state during render, not in an effect).
  const [viewId, setViewId] = useState(view.id)
  if (viewId !== view.id) {
    setViewId(view.id)
    setZoom(1)
    setPan({ x: 0, y: 0 })
    setDragging(false)
  }

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const direction = event.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP
      setZoom((current) => clampZoom(current + direction))
    }

    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [])

  const resetView = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    }
    setDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    const dx = event.clientX - dragRef.current.startX
    const dy = event.clientY - dragRef.current.startY
    setPan({
      x: dragRef.current.originX + dx,
      y: dragRef.current.originY + dy,
    })
  }

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={t(UI_TEXT.landingZoomOut)}
          disabled={zoom <= ZOOM_MIN}
          onClick={() => setZoom((current) => clampZoom(current - ZOOM_STEP))}
        >
          <MinusIcon />
        </Button>
        <span className="min-w-12 text-center text-xs font-medium text-muted-foreground tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={t(UI_TEXT.landingZoomIn)}
          disabled={zoom >= ZOOM_MAX}
          onClick={() => setZoom((current) => clampZoom(current + ZOOM_STEP))}
        >
          <PlusIcon />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={t(UI_TEXT.landingZoomReset)}
          onClick={resetView}
        >
          <RotateCcwIcon data-icon="inline-start" />
          {t(UI_TEXT.landingZoomReset)}
        </Button>
      </div>

      <div
        ref={viewportRef}
        className="relative min-h-0 flex-1 cursor-grab overflow-hidden rounded-3xl bg-muted/40 ring-1 ring-foreground/10 active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div
          className="absolute inset-0 flex items-center justify-center p-3 sm:p-5"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
            transition: dragging ? "none" : "transform 150ms ease-out",
          }}
        >
          <DrawioSvg
            xml={view.xml}
            eager
            className="w-full max-w-full [&_svg]:max-h-[min(58vh,32rem)] [&_svg]:w-full"
          />
        </div>
      </div>
    </div>
  )
}

export function ArchitectureDiagram() {
  const { t } = useLanguage()
  const [activeId, setActiveId] = useState<string | null>(null)
  const active = ARCHITECTURE_VIEWS.find((v) => v.id === activeId) ?? null

  return (
    <>
      <div id="architecture-diagrams" className="grid gap-4 sm:grid-cols-2">
        {ARCHITECTURE_VIEWS.map((view) => (
          <button
            key={view.id}
            type="button"
            onClick={() => setActiveId(view.id)}
            className="group flex flex-col gap-3 overflow-hidden rounded-4xl bg-card p-4 text-left ring-1 ring-foreground/10 transition-colors hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-foreground">
                {t(UI_TEXT[view.labelKey])}
              </span>
              <span className="text-xs font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                {t(UI_TEXT.landingOpenFullView)}
              </span>
            </div>
            <div className="pointer-events-none rounded-3xl bg-muted/35 p-2 ring-1 ring-foreground/5">
              <DrawioSvg xml={view.xml} className="[&_svg]:max-h-none" />
            </div>
          </button>
        ))}
      </div>

      <Dialog
        open={activeId !== null}
        onOpenChange={(open) => {
          if (!open) setActiveId(null)
        }}
      >
        <DialogContent
          className="flex h-[min(90vh,52rem)] w-[min(96vw,72rem)] max-w-none flex-col overflow-hidden sm:max-w-none"
          showCloseButton
        >
          {active ? (
            <>
              <DialogHeader className="shrink-0 pr-8">
                <DialogTitle className="text-foreground">
                  {t(UI_TEXT[active.labelKey])}
                </DialogTitle>
                <DialogDescription className="sr-only">
                  {t(UI_TEXT.landingOpenFullView)}
                </DialogDescription>
              </DialogHeader>
              <FullViewBody view={active} />
              <div className="flex shrink-0 justify-end">
                <Button variant="outline" onClick={() => setActiveId(null)}>
                  {t(UI_TEXT.landingCloseView)}
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}

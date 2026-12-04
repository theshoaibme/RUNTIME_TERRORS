import { memo, useEffect, useMemo, useRef, useState } from "react"
import {
  absoluteBounds,
  anchorPoint,
  parseDrawioXml,
  type DrawioGraph,
  type DrawioNode,
} from "@/components/landing/drawio-parser"
import { themePaint } from "@/components/landing/drawio-theme"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

type DrawioSvgProps = {
  xml: string
  className?: string
  eager?: boolean
}

const graphCache = new Map<string, DrawioGraph>()

function getGraph(xml: string): DrawioGraph {
  const cached = graphCache.get(xml)
  if (cached) return cached
  const graph = parseDrawioXml(xml)
  graphCache.set(xml, graph)
  return graph
}

function TextLines({
  value,
  x,
  y,
  width,
  height,
  fontSize,
  fontWeight,
  fill,
  align,
}: {
  value: string
  x: number
  y: number
  width: number
  height: number
  fontSize: number
  fontWeight: number
  fill: string
  align: string
}) {
  const lines = value.split("\n")
  const lineHeight = fontSize * 1.28
  const total = Math.max(lines.length, 1) * lineHeight
  const startY = y + (height - total) / 2 + lineHeight * 0.82
  const textAnchor = align === "left" ? "start" : align === "right" ? "end" : "middle"
  const tx = align === "left" ? x + 14 : align === "right" ? x + width - 14 : x + width / 2

  return (
    <text
      x={tx}
      fontSize={fontSize}
      fontWeight={fontWeight}
      fill={fill}
      textAnchor={textAnchor}
      style={{ fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif" }}
    >
      {lines.map((line, i) => (
        <tspan key={`${i}-${line}`} x={tx} y={startY + i * lineHeight}>
          {line || " "}
        </tspan>
      ))}
    </text>
  )
}

function NodeShape({
  node,
  byId,
}: {
  node: DrawioNode
  byId: Map<string, DrawioNode>
}) {
  const b = absoluteBounds(node, byId)
  const paint = themePaint({
    fillColor: node.style.fillColor,
    strokeColor: node.style.strokeColor,
    fontColor: node.style.fontColor,
    isText: node.style.isText,
    isSwimlane: node.style.isSwimlane,
  })
  const fontSize = node.style.fontSize ?? 12
  const fontWeight = node.style.fontStyle === 1 ? 650 : 500
  const radius = node.style.rounded || node.style.isSwimlane ? 16 : 10
  const dash = node.style.dashed ? "7 5" : undefined

  if (node.style.isText) {
    return (
      <TextLines
        value={node.value}
        x={b.x}
        y={b.y}
        width={b.width}
        height={b.height}
        fontSize={fontSize}
        fontWeight={fontWeight}
        fill={paint.text}
        align={node.style.align ?? "left"}
      />
    )
  }

  if (node.style.shape === "cylinder3") {
    const ry = Math.min(12, b.height * 0.14)
    return (
      <g>
        <ellipse
          cx={b.x + b.width / 2}
          cy={b.y + ry}
          rx={b.width / 2}
          ry={ry}
          fill={paint.fill}
          stroke={paint.stroke}
          strokeWidth={node.style.strokeWidth}
        />
        <rect x={b.x} y={b.y + ry} width={b.width} height={b.height - ry * 2} fill={paint.fill} />
        <path
          d={`M ${b.x} ${b.y + ry} V ${b.y + b.height - ry} A ${b.width / 2} ${ry} 0 0 0 ${b.x + b.width} ${b.y + b.height - ry} V ${b.y + ry}`}
          fill="none"
          stroke={paint.stroke}
          strokeWidth={node.style.strokeWidth}
        />
        <ellipse
          cx={b.x + b.width / 2}
          cy={b.y + b.height - ry}
          rx={b.width / 2}
          ry={ry}
          fill={paint.fill}
          stroke={paint.stroke}
          strokeWidth={node.style.strokeWidth}
        />
        <TextLines
          value={node.value}
          x={b.x}
          y={b.y}
          width={b.width}
          height={b.height}
          fontSize={fontSize}
          fontWeight={fontWeight}
          fill={paint.text}
          align="center"
        />
      </g>
    )
  }

  if (node.style.isSwimlane) {
    const header = node.style.startSize ?? 28
    return (
      <g>
        <rect
          x={b.x}
          y={b.y}
          width={b.width}
          height={b.height}
          rx={radius}
          ry={radius}
          fill={paint.fill}
          stroke={paint.stroke}
          strokeWidth={Math.max(node.style.strokeWidth ?? 1, 1.25)}
          strokeDasharray={dash}
        />
        <path
          d={`M ${b.x + 8} ${b.y + header} H ${b.x + b.width - 8}`}
          stroke={paint.stroke}
          strokeWidth={1}
          opacity={0.35}
        />
        <TextLines
          value={node.value}
          x={b.x}
          y={b.y}
          width={b.width}
          height={header}
          fontSize={fontSize}
          fontWeight={700}
          fill={paint.text}
          align="left"
        />
      </g>
    )
  }

  return (
    <g>
      <rect
        x={b.x}
        y={b.y}
        width={b.width}
        height={b.height}
        rx={radius}
        ry={radius}
        fill={paint.fill}
        stroke={paint.stroke}
        strokeWidth={Math.max(node.style.strokeWidth ?? 1, 1.25)}
        strokeDasharray={dash}
      />
      {node.value ? (
        <TextLines
          value={node.value}
          x={b.x}
          y={b.y}
          width={b.width}
          height={b.height}
          fontSize={fontSize}
          fontWeight={fontWeight}
          fill={paint.text}
          align="center"
        />
      ) : null}
    </g>
  )
}

function DiagramSvg({ xml }: { xml: string }) {
  const graph = useMemo(() => getGraph(xml), [xml])
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph])
  const vertices = useMemo(
    () =>
      [...graph.nodes.filter((n) => n.isVertex)].sort(
        (a, b) =>
          Number(b.style.isSwimlane) - Number(a.style.isSwimlane) ||
          Number(a.style.isText) - Number(b.style.isText)
      ),
    [graph]
  )
  const edges = useMemo(
    () => graph.nodes.filter((n) => n.isEdge && n.source && n.target),
    [graph]
  )

  return (
    <svg
      viewBox={`0 0 ${graph.pageWidth} ${graph.pageHeight}`}
      width="100%"
      height="auto"
      role="img"
      className="mx-auto block h-auto max-h-none w-full max-w-full"
      preserveAspectRatio="xMidYMid meet"
    >
      <rect width={graph.pageWidth} height={graph.pageHeight} fill="transparent" />
      {edges.map((edge) => {
        const source = byId.get(edge.source!)
        const target = byId.get(edge.target!)
        if (!source || !target) return null
        const start = anchorPoint(source, byId, edge.style.exitX ?? 0.5, edge.style.exitY ?? 0.5)
        const end = anchorPoint(target, byId, edge.style.entryX ?? 0.5, edge.style.entryY ?? 0.5)
        const pathPoints = [start, ...edge.points, end]
        const d = pathPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ")
        const paint = themePaint({
          strokeColor: edge.style.strokeColor,
          isEdge: true,
        })
        const width = Math.max(edge.style.strokeWidth ?? 1.5, 1.5)
        const labelX = pathPoints.reduce((s, p) => s + p.x, 0) / pathPoints.length
        const labelY = pathPoints.reduce((s, p) => s + p.y, 0) / pathPoints.length

        return (
          <g key={edge.id}>
            <defs>
              <marker
                id={`arrow-${edge.id}`}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill={paint.stroke} />
              </marker>
            </defs>
            <path
              d={d}
              fill="none"
              stroke={paint.stroke}
              strokeWidth={width}
              strokeDasharray={edge.style.dashed ? "7 5" : undefined}
              markerEnd={`url(#arrow-${edge.id})`}
            />
            {edge.value ? (
              <text
                x={labelX}
                y={labelY - 6}
                textAnchor="middle"
                fontSize={edge.style.fontSize ?? 10}
                fontWeight={600}
                fill={paint.text}
                style={{ fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif" }}
              >
                {edge.value}
              </text>
            ) : null}
          </g>
        )
      })}
      {vertices.map((node) => (
        <NodeShape key={node.id} node={node} byId={byId} />
      ))}
    </svg>
  )
}

export const DrawioSvg = memo(function DrawioSvg({
  xml,
  className,
  eager = false,
}: DrawioSvgProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(eager)

  useEffect(() => {
    if (eager) {
      setVisible(true)
      return
    }
    const el = hostRef.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true)
          io.disconnect()
        }
      },
      { rootMargin: "140px 0px" }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [eager])

  return (
    <div
      ref={hostRef}
      className={cn("w-full overflow-x-auto [content-visibility:auto]", className)}
    >
      {visible ? (
        <DiagramSvg xml={xml} />
      ) : (
        <Skeleton className="mx-auto h-44 w-full max-w-4xl rounded-4xl" />
      )}
    </div>
  )
})

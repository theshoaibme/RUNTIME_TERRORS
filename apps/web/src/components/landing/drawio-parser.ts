export type DrawioStyle = {
  fillColor?: string
  strokeColor?: string
  fontColor?: string
  fontSize?: number
  fontStyle?: number
  rounded?: boolean
  dashed?: boolean
  strokeWidth?: number
  shape?: string
  isText?: boolean
  isSwimlane?: boolean
  startSize?: number
  align?: string
  exitX?: number
  exitY?: number
  entryX?: number
  entryY?: number
}

export type DrawioNode = {
  id: string
  parent: string
  value: string
  style: DrawioStyle
  x: number
  y: number
  width: number
  height: number
  isVertex: boolean
  isEdge: boolean
  source?: string
  target?: string
  points: Array<{ x: number; y: number }>
}

export type DrawioGraph = {
  pageWidth: number
  pageHeight: number
  nodes: DrawioNode[]
}

function decodeValue(raw: string): string {
  return raw
    .replace(/&#xa;/gi, "\n")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

function parseStyleMap(style: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const part of style.split(";")) {
    if (!part) continue
    const eq = part.indexOf("=")
    if (eq === -1) {
      map.set(part, "1")
      continue
    }
    map.set(part.slice(0, eq), part.slice(eq + 1))
  }
  return map
}

function parseStyle(style: string): DrawioStyle {
  const map = parseStyleMap(style)
  const get = (key: string) => map.get(key)
  const num = (key: string) => {
    const v = get(key)
    return v === undefined ? undefined : Number(v)
  }

  return {
    fillColor: get("fillColor") === "none" ? "transparent" : get("fillColor"),
    strokeColor: get("strokeColor") === "none" ? "transparent" : get("strokeColor"),
    fontColor: get("fontColor"),
    fontSize: num("fontSize"),
    fontStyle: num("fontStyle"),
    rounded: get("rounded") === "1",
    dashed: get("dashed") === "1",
    strokeWidth: num("strokeWidth") ?? 1,
    shape: get("shape"),
    isText: style.startsWith("text;"),
    isSwimlane: style.startsWith("swimlane;"),
    startSize: num("startSize") ?? 28,
    align: get("align") ?? "center",
    exitX: num("exitX"),
    exitY: num("exitY"),
    entryX: num("entryX"),
    entryY: num("entryY"),
  }
}

function attr(el: Element, name: string): string | undefined {
  return el.getAttribute(name) ?? undefined
}

export function parseDrawioXml(xml: string): DrawioGraph {
  const doc = new DOMParser().parseFromString(xml, "application/xml")
  const model = doc.querySelector("mxGraphModel")
  const pageWidth = Number(model?.getAttribute("pageWidth") ?? 1240)
  const pageHeight = Number(model?.getAttribute("pageHeight") ?? 760)

  const nodes: DrawioNode[] = []
  for (const cell of Array.from(doc.querySelectorAll("mxCell"))) {
    const id = attr(cell, "id")
    if (!id || id === "0" || id === "1") continue
    const geometry = cell.querySelector("mxGeometry")
    const styleRaw = attr(cell, "style") ?? ""
    const points = Array.from(geometry?.querySelectorAll("mxPoint") ?? []).map((p) => ({
      x: Number(p.getAttribute("x") ?? 0),
      y: Number(p.getAttribute("y") ?? 0),
    }))

    nodes.push({
      id,
      parent: attr(cell, "parent") ?? "1",
      value: decodeValue(attr(cell, "value") ?? ""),
      style: parseStyle(styleRaw),
      x: Number(geometry?.getAttribute("x") ?? 0),
      y: Number(geometry?.getAttribute("y") ?? 0),
      width: Number(geometry?.getAttribute("width") ?? 0),
      height: Number(geometry?.getAttribute("height") ?? 0),
      isVertex: cell.getAttribute("vertex") === "1",
      isEdge: cell.getAttribute("edge") === "1",
      source: attr(cell, "source"),
      target: attr(cell, "target"),
      points,
    })
  }

  return { pageWidth, pageHeight, nodes }
}

export function absoluteBounds(
  node: DrawioNode,
  byId: Map<string, DrawioNode>
): { x: number; y: number; width: number; height: number } {
  let x = node.x
  let y = node.y
  let parentId = node.parent
  while (parentId && parentId !== "0" && parentId !== "1") {
    const parent = byId.get(parentId)
    if (!parent) break
    x += parent.x
    y += parent.y
    parentId = parent.parent
  }
  return { x, y, width: node.width, height: node.height }
}

export function anchorPoint(
  node: DrawioNode,
  byId: Map<string, DrawioNode>,
  ax = 0.5,
  ay = 0.5
): { x: number; y: number } {
  const b = absoluteBounds(node, byId)
  return { x: b.x + b.width * ax, y: b.y + b.height * ay }
}

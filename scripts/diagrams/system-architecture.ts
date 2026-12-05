/**
 * Single source for the system architecture diagram.
 *
 *   bun run scripts/diagrams/system-architecture.ts
 *
 * Writes an editable draw.io file and a PNG rendered from the same layout,
 * so the two never drift apart:
 *   docs/architecture/system-architecture.drawio
 *   docs/architecture/png/system-architecture.png
 *
 * Every label is checked against the repository. Edges are routed through
 * the gutters between zones so no line crosses a label.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = join(import.meta.dir, '..', '..');
const DRAWIO_PATH = join(ROOT, 'docs', 'architecture', 'system-architecture.drawio');
const PNG_PATH = join(ROOT, 'docs', 'architecture', 'png', 'system-architecture.png');

const WIDTH = 1600;
const HEIGHT = 1150;
const SUBTITLE =
  'Two load-balanced API instances, a separate worker and swappable adapters around a hexagonal core. The core imports no framework, DB, HTTP, LLM, Git or K8s code (checked by apps/core/tests/architecture.test.ts).';
const FONT = 'Inter, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
const MONO = '"SF Mono", Menlo, Consolas, monospace';

// ---------------------------------------------------------------------------
// Palette: flat surfaces, one hue per zone, no shadows
// ---------------------------------------------------------------------------

interface Tone {
  zoneFill: string;
  zoneStroke: string;
  heading: string;
  nodeStroke: string;
  barFill: string;
}

const TONES = {
  neutral: { zoneFill: '#F8FAFC', zoneStroke: '#CBD5E1', heading: '#0F172A', nodeStroke: '#CBD5E1', barFill: '#F1F5F9' },
  serving: { zoneFill: '#EFF6FF', zoneStroke: '#BFDBFE', heading: '#1E3A8A', nodeStroke: '#93C5FD', barFill: '#DBEAFE' },
  core: { zoneFill: '#F0FDF4', zoneStroke: '#BBF7D0', heading: '#14532D', nodeStroke: '#86EFAC', barFill: '#DCFCE7' },
  adapters: { zoneFill: '#FFF7ED', zoneStroke: '#FED7AA', heading: '#7C2D12', nodeStroke: '#FDBA74', barFill: '#FFEDD5' },
} satisfies Record<string, Tone>;

const INK = '#0F172A';
const MUTED = '#475569';
const SUBTLE = '#64748B';

const FLOW = {
  request: { color: '#475569', label: 'Request and command flow' },
  telemetry: { color: '#0D9488', label: 'Telemetry and change data' },
  action: { color: '#EA580C', label: 'Outbound call to an external system' },
} as const;
type FlowKind = keyof typeof FLOW;

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------

type LineStyle = 'title' | 'ref' | 'path' | 'body';
interface Line {
  text: string;
  style: LineStyle;
}

interface Box {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tone: Tone;
  lines: Line[];
  kind: 'node' | 'bar' | 'store';
  align?: 'center' | 'left';
}

interface Zone {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tone: Tone;
  title: string;
  note?: string;
}

interface Edge {
  id: string;
  kind: FlowKind;
  points: Array<[number, number]>;
  arrow: boolean;
  label?: { text: string; x: number; y: number };
}

const LINE_METRICS: Record<LineStyle, { size: number; height: number; weight: number; color: string; family: string }> = {
  title: { size: 12.5, height: 17, weight: 600, color: INK, family: FONT },
  ref: { size: 10.5, height: 14, weight: 600, color: SUBTLE, family: FONT },
  path: { size: 10.5, height: 15, weight: 400, color: MUTED, family: MONO },
  body: { size: 11, height: 15, weight: 400, color: MUTED, family: FONT },
};

const t = (text: string): Line => ({ text, style: 'title' });
const r = (text: string): Line => ({ text, style: 'ref' });
const p = (text: string): Line => ({ text, style: 'path' });
const b = (text: string): Line => ({ text, style: 'body' });

function node(id: string, x: number, y: number, w: number, h: number, tone: Tone, lines: Line[]): Box {
  return { id, x, y, w, h, tone, lines, kind: 'node' };
}

function bar(id: string, x: number, y: number, w: number, h: number, tone: Tone, lines: Line[]): Box {
  return { id, x, y, w, h, tone, lines, kind: 'bar' };
}

// ---------------------------------------------------------------------------
// Layout (8 px grid; three columns: sources | platform | targets)
// ---------------------------------------------------------------------------

const LEFT = { x: 40, w: 300 };
const CENTER = { x: 380, w: 840 };
const RIGHT = { x: 1260, w: 300 };
const TOP = 100;
const BOTTOM = 1090;
const INNER = 16;

const leftNode = (id: string, y: number, h: number, lines: Line[]) =>
  node(id, LEFT.x + INNER, y, LEFT.w - 2 * INNER, h, TONES.neutral, lines);
const rightNode = (id: string, y: number, h: number, lines: Line[]) =>
  node(id, RIGHT.x + INNER, y, RIGHT.w - 2 * INNER, h, TONES.neutral, lines);

// Center column grid
const CX = CENTER.x + 20; // 400
const CW = CENTER.w - 40; // 800
const ROW_H = 64;
const ROW_Y = [836, 908, 980];
const CELL_W = 395;
const CELL_RIGHT_X = CX + CW - CELL_W; // 805

const zones: Zone[] = [
  { id: 'z-sources', x: LEFT.x, y: TOP, w: LEFT.w, h: BOTTOM - TOP, tone: TONES.neutral, title: 'Operators, sources and telemetry' },
  { id: 'z-serving', x: CENTER.x, y: TOP, w: CENTER.w, h: 260, tone: TONES.serving, title: 'Serving and storage (R17)', note: 'docker-compose.yml' },
  { id: 'z-core', x: CENTER.x, y: 400, w: CENTER.w, h: 370, tone: TONES.core, title: 'Hexagonal domain core', note: 'apps/core/src/domain' },
  { id: 'z-adapters', x: CENTER.x, y: 794, w: CENTER.w, h: BOTTOM - 794, tone: TONES.adapters, title: 'Adapters — chosen by .env or POST /adapter-switch', note: 'apps/core/src/adapters' },
  { id: 'z-targets', x: RIGHT.x, y: TOP, w: RIGHT.w, h: BOTTOM - TOP, tone: TONES.neutral, title: 'Configuration, quality and targets' },
];

const boxes: Box[] = [
  // Left column
  leftNode('operators', 140, 80, [t('Operators'), b('SRE on Call · Platform Engineer'), b('Service Owner · Engineering Manager')]),
  leftNode('mesh', 260, 72, [t('Kolapata Pay service mesh'), b('8 SLO services, e.g. gateway-edge,'), b('payments-api, ledger-service')]),
  leftNode('collector', 364, 104, [t('OpenTelemetry Collector (R7)'), b('receivers: otlp · prometheus'), b('memory_limiter · batch · resource'), b('transform · tail_sampling')]),
  leftNode('backends', 500, 72, [t('Signal backends'), b('Prometheus :9090 · Loki :3100'), b('Tempo :3200')]),
  leftNode('fixtures', 604, 72, [t('Appendix A fixtures'), p('fixtures/ · scenarios A–R'), b('columnar request_observations')]),
  leftNode('changes', 900, 80, [t('Change sources (R10)'), b('Git · GitOps controller'), b('Kubernetes audit · feature flags')]),

  // Serving zone
  node('ui', 400, 150, 200, 132, TONES.serving, [t('Operator UI'), p('apps/web'), b('Vite · React 19 · shadcn/ui'), b('English + Bangla'), b('4 roles · Read-Only Mode')]),
  node('nginx', 640, 176, 150, 80, TONES.serving, [t('Nginx :8080'), b('/api/ to the API pool'), b('max_fails=2')]),
  node('api1', 830, 140, 170, 56, TONES.serving, [t('core-api-1'), b('Hono · /healthz · /readyz')]),
  node('api2', 830, 208, 170, 56, TONES.serving, [t('core-api-2'), b('Hono · /healthz · /readyz')]),
  node('worker', 830, 284, 170, 56, TONES.serving, [t('core-worker'), b('outbox dispatch · Saga steps')]),
  { id: 'store', x: 1030, y: 140, w: 170, h: 200, tone: TONES.serving, kind: 'store', lines: [t('Shared store'), b('PostgreSQL 16 (Compose)'), b('SQLite WAL (local)'), b(' '), b('incidents · history'), b('outbox · idempotency keys')] },

  // Core zone
  bar('driving', CX, 444, CW, 36, TONES.core, [{ text: 'Driving port: IncidentCommand — called by 62 HTTP routes and the worker', style: 'title' }]),
  bar('pipeline', CX, 492, CW, 52, TONES.core, [t('8-stage pipeline (Pipes and Filters)'), b('Collect → Observe → Correlate → Attribute → Decide → Remediate → Verify → Learn')]),
  ...(
    [
      ['slo', [t('SLO engine'), r('R1 · R8'), p('domain/slo/'), b('exclusions · burn tiers'), b('request + metric paths')]],
      ['attribution', [t('Attribution'), r('R2 · R3 · R9 · R10'), p('domain/attribution/'), b('flags × reporter'), b('ranked candidates')]],
      ['lifecycle', [t('Lifecycle'), r('R5 · R6'), p('domain/lifecycle/'), b('10-state machine'), b('invalid moves throw')]],
      ['safety', [t('Safety chain'), r('R4'), p('domain/safety/'), b('8 guards in order'), b('refusal names the guard')]],
      ['agent', [t('Bounded agent'), r('R15 · R16'), p('domain/agent/'), b('L0–L3 · kill switch'), b('5 guardrail layers')]],
    ] as Array<[string, Line[]]>
  ).map(([id, lines], i) => node(id, CX + i * 162, 556, 152, 112, TONES.core, lines)),
  bar('driven', CX, 680, CW, 52, TONES.core, [t('Driven ports (domain/ports/index.ts)'), b('MetricsQuery · LogQuery · TraceQuery · ChangeEvent · Remediation · Reasoning · Notification · AuditStore · Clock')]),

  // Adapters zone: left cells face sources, right cells face targets
  node('a-telemetry', CX, ROW_Y[0], CELL_W, ROW_H, TONES.adapters, [t('Telemetry: fixture or live-otel'), b('MetricsQuery · LogQuery · TraceQuery'), b('circuit breaker, labelled degraded mode')]),
  node('a-notify', CELL_RIGHT_X, ROW_Y[0], CELL_W, ROW_H, TONES.adapters, [t('Notification: console-webhook · Clock: system'), b('operator notifications'), b('platform alerts')]),
  node('a-changes', CX, ROW_Y[1], CELL_W, ROW_H, TONES.adapters, [t('Change events: multi-source'), b('Git · GitOps · Kubernetes audit · feature flags'), b('author, merger, bot and service account kept apart')]),
  node('a-reasoning', CELL_RIGHT_X, ROW_Y[1], CELL_W, ROW_H, TONES.adapters, [t('Reasoning: rules, llm or fault'), b('LLM circuit breaker falls back to rules'), b('fault adapter drives scenario R')]),
  node('a-store', CX, ROW_Y[2], CELL_W, ROW_H, TONES.adapters, [t('AuditStore: SQLite or PostgreSQL'), b('history · outbox · idempotency keys'), b('picked by DATABASE_URL')]),
  node('a-remediation', CELL_RIGHT_X, ROW_Y[2], CELL_W, ROW_H, TONES.adapters, [t('Remediation: simulated or git-pr'), b('Saga: revert PR → approval and CI → sync'), b('compensations run in reverse on failure')]),
  bar('rust', CX, 1052, CW, 26, TONES.adapters, [b('Optional native SLI kernel: crates/slo-engine through bun:ffi — falls back to TypeScript when not built')]),

  // Right column
  rightNode('config', 140, 88, [t('Configuration'), p('config/slo.config.json'), p('config/platform.config.json'), p('.env (from .env.example)')]),
  rightNode('quality', 252, 104, [t('Quality gates'), b('architecture · contract · safety'), b('replay · chaos · Appendix A tests'), b('Playwright smoke: make smoke')]),
  rightNode('self', 380, 120, [t('Platform self-telemetry (R13)'), b('a span per stage, tool and LLM call'), b('own SLO and dead man’s switch'), b('alerts: burn threshold · worker stall'), b('self-heal revert')]),
  rightNode('ports', 524, 88, [t('Endpoints'), b('local: API :4001 · UI :5173'), b('Docker: Nginx :8080'), b('OTel Collector :4317 / :4318')]),
  rightNode('t-notify', ROW_Y[0], ROW_H, [t('Notification targets'), b('console and webhook')]),
  rightNode('t-llm', ROW_Y[1], ROW_H, [t('LLM endpoint (optional)'), b('OpenAI-compatible or local Ollama')]),
  rightNode('t-git', ROW_Y[2], ROW_H, [t('Git provider and GitOps (R11)'), b('revert PR · human approval · sync')]),
];

const mid = (row: number) => ROW_Y[row] + ROW_H / 2;
const RIGHT_EDGE = CX + CW; // 1200
const TARGET_X = RIGHT.x + INNER; // 1276
const GUTTER_LEFT = 360;

const edges: Edge[] = [
  // Request and command flow
  { id: 'e-op-ui', kind: 'request', arrow: true, points: [[324, 180], [400, 180]] },
  { id: 'e-ui-nginx', kind: 'request', arrow: true, points: [[600, 216], [640, 216]] },
  { id: 'e-nginx-api1', kind: 'request', arrow: true, points: [[790, 216], [810, 216], [810, 168], [830, 168]] },
  { id: 'e-nginx-api2', kind: 'request', arrow: true, points: [[790, 216], [810, 216], [810, 236], [830, 236]] },
  { id: 'e-api1-store', kind: 'request', arrow: true, points: [[1000, 168], [1030, 168]] },
  { id: 'e-api2-store', kind: 'request', arrow: true, points: [[1000, 236], [1030, 236]] },
  { id: 'e-worker-store', kind: 'request', arrow: true, points: [[1000, 312], [1030, 312]] },
  { id: 'e-serving-core', kind: 'request', arrow: true, points: [[915, 340], [915, 444]], label: { text: 'commands', x: 923, y: 384 } },
  { id: 'e-core-adapters', kind: 'request', arrow: true, points: [[800, 732], [800, 836]], label: { text: 'implemented by', x: 808, y: 778 } },

  // Telemetry and change data
  { id: 'e-mesh-collector', kind: 'telemetry', arrow: true, points: [[190, 332], [190, 364]] },
  { id: 'e-collector-backends', kind: 'telemetry', arrow: true, points: [[190, 468], [190, 500]] },
  { id: 'e-backends-telemetry', kind: 'telemetry', arrow: true, points: [[324, 536], [GUTTER_LEFT, 536], [GUTTER_LEFT, mid(0)], [CX, mid(0)]] },
  { id: 'e-fixtures-telemetry', kind: 'telemetry', arrow: false, points: [[324, 640], [GUTTER_LEFT, 640]] },
  { id: 'e-changes-adapter', kind: 'telemetry', arrow: true, points: [[324, mid(1)], [CX, mid(1)]] },

  // Outbound calls
  { id: 'e-notify', kind: 'action', arrow: true, points: [[RIGHT_EDGE, mid(0)], [TARGET_X, mid(0)]] },
  { id: 'e-llm', kind: 'action', arrow: true, points: [[RIGHT_EDGE, mid(1)], [TARGET_X, mid(1)]] },
  { id: 'e-git', kind: 'action', arrow: true, points: [[RIGHT_EDGE, mid(2)], [TARGET_X, mid(2)]] },
];

const legend = { x: LEFT.x + INNER, y: 712, w: LEFT.w - 2 * INNER, h: 120 };

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function textBlockHeight(lines: Line[]): number {
  return lines.reduce((acc, line) => acc + LINE_METRICS[line.style].height, 0);
}

// ---------------------------------------------------------------------------
// SVG renderer
// ---------------------------------------------------------------------------

function svgText(x: number, y: number, line: Line, anchor: 'middle' | 'start'): string {
  const m = LINE_METRICS[line.style];
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family='${m.family}' font-size="${m.size}" font-weight="${m.weight}" fill="${m.color}">${escapeXml(line.text)}</text>`;
}

function svgLines(box: Box): string {
  const total = textBlockHeight(box.lines);
  const centerX = box.x + box.w / 2;
  let y = box.y + (box.h - total) / 2;
  if (box.kind === 'store') y += 8;
  return box.lines
    .map((line) => {
      const m = LINE_METRICS[line.style];
      y += m.height;
      return svgText(centerX, y - 4, line, 'middle');
    })
    .join('');
}

function svgBox(box: Box): string {
  if (box.kind === 'store') {
    const rx = box.w / 2;
    const ry = 12;
    const cx = box.x + rx;
    const top = box.y + ry;
    const bottom = box.y + box.h - ry;
    return [
      `<path d="M${box.x},${top} L${box.x},${bottom} A${rx},${ry} 0 0 0 ${box.x + box.w},${bottom} L${box.x + box.w},${top}" fill="#FFFFFF" stroke="${box.tone.nodeStroke}" stroke-width="1.2"/>`,
      `<ellipse cx="${cx}" cy="${top}" rx="${rx}" ry="${ry}" fill="${box.tone.barFill}" stroke="${box.tone.nodeStroke}" stroke-width="1.2"/>`,
      svgLines(box),
    ].join('');
  }
  const fill = box.kind === 'bar' ? box.tone.barFill : '#FFFFFF';
  return `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="8" fill="${fill}" stroke="${box.tone.nodeStroke}" stroke-width="1.2"/>${svgLines(box)}`;
}

function svgZone(zone: Zone): string {
  const header = `<text x="${zone.x + 16}" y="${zone.y + 24}" font-family='${FONT}' font-size="13" font-weight="700" fill="${zone.tone.heading}">${escapeXml(zone.title)}</text>`;
  const note = zone.note
    ? `<text x="${zone.x + zone.w - 16}" y="${zone.y + 24}" text-anchor="end" font-family='${MONO}' font-size="10.5" fill="${SUBTLE}">${escapeXml(zone.note)}</text>`
    : '';
  return `<rect x="${zone.x}" y="${zone.y}" width="${zone.w}" height="${zone.h}" rx="12" fill="${zone.tone.zoneFill}" stroke="${zone.tone.zoneStroke}" stroke-width="1.2"/>${header}${note}`;
}

function svgEdge(edge: Edge): string {
  const color = FLOW[edge.kind].color;
  const d = edge.points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ');
  const marker = edge.arrow ? ` marker-end="url(#arrow-${edge.kind})"` : '';
  const label = edge.label
    ? `<text x="${edge.label.x}" y="${edge.label.y}" font-family='${FONT}' font-size="10.5" font-style="italic" fill="${color}">${escapeXml(edge.label.text)}</text>`
    : '';
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.6"${marker}/>${label}`;
}

function svgLegend(): string {
  const rows = (Object.keys(FLOW) as FlowKind[])
    .map((kind, i) => {
      const y = legend.y + 48 + i * 24;
      const x = legend.x + 16;
      return `<path d="M${x},${y} L${x + 36},${y}" stroke="${FLOW[kind].color}" stroke-width="1.6" marker-end="url(#arrow-${kind})"/><text x="${x + 48}" y="${y + 4}" font-family='${FONT}' font-size="11" fill="${MUTED}">${escapeXml(FLOW[kind].label)}</text>`;
    })
    .join('');
  return `<rect x="${legend.x}" y="${legend.y}" width="${legend.w}" height="${legend.h}" rx="8" fill="#FFFFFF" stroke="${TONES.neutral.nodeStroke}" stroke-width="1.2"/><text x="${legend.x + 16}" y="${legend.y + 24}" font-family='${FONT}' font-size="12.5" font-weight="600" fill="${INK}">Legend</text>${rows}`;
}

function renderSvg(): string {
  const markers = (Object.keys(FLOW) as FlowKind[])
    .map(
      (kind) =>
        `<marker id="arrow-${kind}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${FLOW[kind].color}"/></marker>`
    )
    .join('');
  const junction = `<circle cx="${GUTTER_LEFT}" cy="640" r="3" fill="${FLOW.telemetry.color}"/>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">`,
    `<defs>${markers}</defs>`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="#FFFFFF"/>`,
    `<text x="40" y="52" font-family='${FONT}' font-size="22" font-weight="700" fill="${INK}">CHA-BAGAN OPS AI — System Architecture</text>`,
    `<text x="40" y="78" font-family='${FONT}' font-size="13" fill="${MUTED}">${escapeXml(SUBTITLE)}</text>`,
    ...zones.map(svgZone),
    ...edges.map(svgEdge),
    junction,
    ...boxes.map(svgBox),
    svgLegend(),
    `<text x="40" y="${HEIGHT - 28}" font-family='${FONT}' font-size="11" fill="${SUBTLE}">Generated by scripts/diagrams/system-architecture.ts · editable source: docs/architecture/system-architecture.drawio</text>`,
    '</svg>',
  ].join('');
}

// ---------------------------------------------------------------------------
// draw.io renderer
// ---------------------------------------------------------------------------

function htmlLabel(lines: Line[]): string {
  return lines
    .map((line) => {
      const m = LINE_METRICS[line.style];
      const family = line.style === 'path' ? `font-family:${MONO.replace(/"/g, '')};` : '';
      return `<span style="font-size:${m.size}px;font-weight:${m.weight};color:${m.color};${family}">${escapeXml(line.text)}</span>`;
    })
    .join('<br>');
}

function drawioVertex(id: string, value: string, style: string, x: number, y: number, w: number, h: number): string {
  return `    <mxCell id="${id}" value="${escapeXml(value)}" style="${style}" vertex="1" parent="1">\n      <mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/>\n    </mxCell>`;
}

function drawioBox(box: Box): string {
  const base = `html=1;whiteSpace=wrap;fontFamily=Inter;strokeColor=${box.tone.nodeStroke};strokeWidth=1.2;`;
  const style =
    box.kind === 'store'
      ? `shape=cylinder3;boundedLbl=1;size=12;fillColor=#FFFFFF;${base}`
      : `rounded=1;arcSize=${box.kind === 'bar' ? 14 : 8};absoluteArcSize=0;fillColor=${box.kind === 'bar' ? box.tone.barFill : '#FFFFFF'};${base}`;
  return drawioVertex(box.id, htmlLabel(box.lines), style, box.x, box.y, box.w, box.h);
}

function drawioZone(zone: Zone): string {
  const note = zone.note ? ` <span style="font-weight:400;color:${SUBTLE};font-size:10.5px;">· ${escapeXml(zone.note)}</span>` : '';
  const value = `<b>${escapeXml(zone.title)}</b>${note}`;
  const style = `rounded=1;arcSize=2;absoluteArcSize=1;html=1;whiteSpace=wrap;fillColor=${zone.tone.zoneFill};strokeColor=${zone.tone.zoneStroke};strokeWidth=1.2;verticalAlign=top;align=left;spacingLeft=14;spacingTop=6;fontSize=13;fontColor=${zone.tone.heading};fontFamily=Inter;`;
  return drawioVertex(zone.id, value, style, zone.x, zone.y, zone.w, zone.h);
}

function drawioEdge(edge: Edge): string {
  const color = FLOW[edge.kind].color;
  const [first, ...rest] = edge.points;
  const last = rest[rest.length - 1];
  const waypoints = rest.slice(0, -1);
  const arrow = edge.arrow ? 'endArrow=block;endFill=1;endSize=6;' : 'endArrow=none;';
  const style = `${arrow}html=1;rounded=0;strokeColor=${color};strokeWidth=1.6;fontColor=${color};fontSize=10.5;fontStyle=2;labelBackgroundColor=none;`;
  const points = waypoints.length
    ? `\n        <Array as="points">\n${waypoints.map(([x, y]) => `          <mxPoint x="${x}" y="${y}"/>`).join('\n')}\n        </Array>`
    : '';
  const value = edge.label ? escapeXml(edge.label.text) : '';
  return `    <mxCell id="${edge.id}" value="${value}" style="${style}" edge="1" parent="1">\n      <mxGeometry relative="1" as="geometry">\n        <mxPoint x="${first[0]}" y="${first[1]}" as="sourcePoint"/>\n        <mxPoint x="${last[0]}" y="${last[1]}" as="targetPoint"/>${points}\n      </mxGeometry>\n    </mxCell>`;
}

function drawioLegend(): string[] {
  const cells = [
    drawioVertex('legend', '<b>Legend</b>', `rounded=1;arcSize=8;html=1;whiteSpace=wrap;fillColor=#FFFFFF;strokeColor=${TONES.neutral.nodeStroke};verticalAlign=top;align=left;spacingLeft=14;spacingTop=6;fontSize=12.5;fontColor=${INK};fontFamily=Inter;`, legend.x, legend.y, legend.w, legend.h),
  ];
  (Object.keys(FLOW) as FlowKind[]).forEach((kind, i) => {
    const y = legend.y + 48 + i * 24;
    const x = legend.x + 16;
    cells.push(drawioEdge({ id: `legend-${kind}`, kind, arrow: true, points: [[x, y], [x + 36, y]] }));
    cells.push(drawioVertex(`legend-${kind}-text`, escapeXml(FLOW[kind].label), `text;html=1;align=left;verticalAlign=middle;fontSize=11;fontColor=${MUTED};fontFamily=Inter;`, x + 44, y - 9, 200, 18));
  });
  return cells;
}

function renderDrawio(): string {
  const text = (id: string, value: string, size: number, color: string, bold: boolean, y: number) =>
    drawioVertex(id, escapeXml(value), `text;html=1;align=left;verticalAlign=middle;fontSize=${size};fontColor=${color};fontStyle=${bold ? 1 : 0};fontFamily=Inter;`, 40, y, 1200, 26);
  const cells = [
    text('title', 'CHA-BAGAN OPS AI — System Architecture', 22, INK, true, 32),
    text('subtitle', SUBTITLE, 13, MUTED, false, 62),
    ...zones.map(drawioZone),
    ...edges.map(drawioEdge),
    drawioVertex('junction', '', `ellipse;html=1;fillColor=${FLOW.telemetry.color};strokeColor=none;`, GUTTER_LEFT - 3, 637, 6, 6),
    ...boxes.map(drawioBox),
    ...drawioLegend(),
  ];
  return [
    `<mxfile host="cha-bagan-ops-ai" type="device">`,
    `  <diagram id="system-architecture" name="System Architecture">`,
    `  <mxGraphModel dx="${WIDTH}" dy="${HEIGHT}" grid="1" gridSize="8" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${WIDTH}" pageHeight="${HEIGHT}" math="0" shadow="0">`,
    '  <root>',
    '    <mxCell id="0"/>',
    '    <mxCell id="1" parent="0"/>',
    ...cells,
    '  </root>',
    '  </mxGraphModel>',
    '  </diagram>',
    '</mxfile>',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

async function renderPng(svg: string): Promise<void> {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 2 });
    await page.setContent(`<!doctype html><html><body style="margin:0">${svg}</body></html>`);
    await page.locator('svg').screenshot({ path: PNG_PATH });
  } finally {
    await browser.close();
  }
}

const svg = renderSvg();
writeFileSync(DRAWIO_PATH, renderDrawio(), 'utf-8');
await renderPng(svg);
console.log(`Wrote ${DRAWIO_PATH}\nWrote ${PNG_PATH}`);

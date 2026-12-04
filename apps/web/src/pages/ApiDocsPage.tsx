import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { LanguagesIcon, MoonIcon, SunIcon } from "lucide-react"
import { useTheme } from "@/components/theme-provider"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { API_BASE_URL } from "@/lib/api"
import { STAT_TONE } from "@/lib/status-styles"
import { BrandLogo } from "@/components/ops/BrandLogo"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

interface OpenApiParam {
  name: string
  in: string
  required?: boolean
}

interface OpenApiOperation {
  tags?: string[]
  summary?: string
  parameters?: OpenApiParam[]
  responses?: Record<string, { description?: string }>
}

interface OpenApiDoc {
  openapi: string
  info: { title: string; version: string; description?: string }
  tags?: Array<{ name: string; description?: string }>
  paths: Record<string, Record<string, OpenApiOperation>>
}

interface EndpointItem {
  id: string
  method: "GET" | "POST" | "PATCH" | "DELETE"
  path: string
  tag: string
  summary: string
  parameters: OpenApiParam[]
  responses: Array<{ code: string; description: string }>
}

const FALLBACK_SPEC: OpenApiDoc = {
  openapi: "3.1.0",
  info: {
    title: "CHA-BAGAN OPS AI — Kolapata Pay API",
    version: "1.0.0",
  },
  tags: [
    { name: "Health" },
    { name: "SLO & Telemetry" },
    { name: "Incidents & Recovery" },
    { name: "Workers & Outbox" },
    { name: "Logs & Streams" },
    { name: "Alerts & Config" },
  ],
  paths: {
    "/healthz": {
      get: { tags: ["Health"], summary: "Liveness probe", responses: { "200": { description: "OK" } } },
    },
    "/readyz": {
      get: { tags: ["Health"], summary: "Readiness probe (SQLite / PostgreSQL)", responses: { "200": { description: "Ready" } } },
    },
    "/slo/counters": {
      get: {
        tags: ["SLO & Telemetry"],
        summary: "Compute live SLI counters & exclusions",
        parameters: [{ name: "scenario", in: "query" }],
        responses: { "200": { description: "SLI counters" } },
      },
    },
    "/incidents": {
      get: { tags: ["Incidents & Recovery"], summary: "List incidents", responses: { "200": { description: "Incident list" } } },
    },
    "/workers/status": {
      get: { tags: ["Workers & Outbox"], summary: "Worker heartbeat, outbox counts & logs", responses: { "200": { description: "Worker snapshot" } } },
    },
    "/logs": {
      get: { tags: ["Logs & Streams"], summary: "Unified log explorer across all categories", responses: { "200": { description: "Log items" } } },
    },
    "/alerts": {
      get: { tags: ["Alerts & Config"], summary: "14B platform alerts & self-telemetry", responses: { "200": { description: "Alerts & metrics" } } },
    },
  },
}

function methodTone(method: EndpointItem["method"]): {
  variant: "secondary" | "outline" | "destructive"
  className?: string
} {
  if (method === "GET") return { variant: "secondary", className: STAT_TONE.healthy }
  if (method === "POST") return { variant: "secondary", className: STAT_TONE.info }
  if (method === "PATCH") return { variant: "secondary", className: STAT_TONE.warning }
  return { variant: "destructive" }
}

export function ApiDocsPage() {
  const { lang, setLang, t } = useLanguage()
  const { theme, setTheme } = useTheme()
  const [spec, setSpec] = useState<OpenApiDoc>(FALLBACK_SPEC)
  const [selectedTag, setSelectedTag] = useState("ALL")
  const [query, setQuery] = useState("")
  const [testingId, setTestingId] = useState<string | null>(null)
  const [liveResults, setLiveResults] = useState<
    Record<string, { status: number; body: string }>
  >({})

  useEffect(() => {
    let cancelled = false
    fetch(`${API_BASE_URL}/openapi.json?base=${encodeURIComponent(API_BASE_URL)}`)
      .then((res) => (res.ok ? (res.json() as Promise<OpenApiDoc>) : null))
      .then((doc) => {
        if (!cancelled && doc?.paths) {
          setSpec(doc)
        }
      })
      .catch(() => {
        // use fallback spec when offline
      })
    return () => {
      cancelled = true
    }
  }, [])

  const endpoints = useMemo<EndpointItem[]>(() => {
    const items: EndpointItem[] = []
    for (const [path, methods] of Object.entries(spec.paths)) {
      for (const [rawMethod, op] of Object.entries(methods)) {
        const method = rawMethod.toUpperCase() as EndpointItem["method"]
        items.push({
          id: `${method} ${path}`,
          method,
          path,
          tag: op.tags?.[0] ?? "General",
          summary: op.summary ?? path,
          parameters: op.parameters ?? [],
          responses: Object.entries(op.responses ?? {}).map(([code, info]) => ({
            code,
            description: info.description ?? "",
          })),
        })
      }
    }
    return items
  }, [spec])

  const tags = useMemo(() => {
    const set = new Set<string>()
    for (const ep of endpoints) set.add(ep.tag)
    return Array.from(set)
  }, [endpoints])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return endpoints.filter((ep) => {
      if (selectedTag !== "ALL" && ep.tag !== selectedTag) return false
      if (!q) return true
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q) ||
        ep.tag.toLowerCase().includes(q)
      )
    })
  }, [endpoints, query, selectedTag])

  const handleTryGet = async (ep: EndpointItem) => {
    if (ep.method !== "GET" || ep.path.includes("{") || ep.path.endsWith("/stream")) return
    setTestingId(ep.id)
    try {
      const res = await fetch(`${API_BASE_URL}${ep.path}`)
      const text = await res.text()
      let formatted = text
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2)
      } catch {
        // plain text / YAML
      }
      setLiveResults((prev) => ({
        ...prev,
        [ep.id]: { status: res.status, body: formatted.slice(0, 2400) },
      }))
    } catch (err) {
      setLiveResults((prev) => ({
        ...prev,
        [ep.id]: {
          status: 0,
          body: err instanceof Error ? err.message : "Request failed",
        },
      }))
    } finally {
      setTestingId(null)
    }
  }

  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)

  return (
    <div className="animate-in fade-in duration-200 min-h-screen bg-background text-foreground">
      <header className="bg-card px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo />
            <Badge variant="secondary" className={STAT_TONE.healthy}>
              {t(UI_TEXT.apiDocsPublicBadge)}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label={isDark ? t(UI_TEXT.switchToLight) : t(UI_TEXT.switchToDark)}
              onClick={() => setTheme(isDark ? "light" : "dark")}
            >
              {isDark ? <SunIcon /> : <MoonIcon />}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLang(lang === "bn" ? "en" : "bn")}
            >
              <LanguagesIcon data-icon="inline-start" />
              {t(UI_TEXT.langToggleLabel)}
            </Button>
            <Button
              nativeButton={false}
              variant="outline"
              size="sm"
              render={<a href={`${API_BASE_URL}/openapi.json`} target="_blank" rel="noopener noreferrer" />}
            >
              {t(UI_TEXT.apiDocsDownloadSpec)}
            </Button>
            <Button nativeButton={false} size="sm" render={<Link to="/" />}>
              {t(UI_TEXT.apiDocsBackHome)}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.apiDocsTitle)}</h1>
            <p className="text-sm text-muted-foreground">{t(UI_TEXT.apiDocsSubtitle)}</p>
          </div>
          <Input
            className="w-64"
            placeholder={t(UI_TEXT.searchPlaceholder)}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <Tabs value={selectedTag} onValueChange={setSelectedTag} className="w-full min-w-0">
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1.5 p-1">
            <TabsTrigger value="ALL" className="gap-1.5">
              <span>{t(UI_TEXT.apiDocsAllTags)}</span>
              <Badge variant="secondary" className="tabular-nums">
                {endpoints.length}
              </Badge>
            </TabsTrigger>
            {tags.map((tag) => (
              <TabsTrigger key={tag} value={tag} className="gap-1.5">
                <span>{tag}</span>
                <Badge variant="secondary" className="tabular-nums">
                  {endpoints.filter((e) => e.tag === tag).length}
                </Badge>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {filtered.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{t(UI_TEXT.apiDocsEmptyTitle)}</EmptyTitle>
              <EmptyDescription>{t(UI_TEXT.apiDocsEmptyDesc)}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ScrollArea className="h-[calc(100vh-280px)] w-full pr-3">
            <div className="flex flex-col gap-3">
              {filtered.map((ep) => {
                const tone = methodTone(ep.method)
                const canTry =
                  ep.method === "GET" && !ep.path.includes("{") && !ep.path.endsWith("/stream")
                const result = liveResults[ep.id]
                return (
                  <Card key={ep.id} size="sm">
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                          <Badge variant={tone.variant} className={`font-mono ${tone.className ?? ""}`}>
                            {ep.method}
                          </Badge>
                          <CardTitle className="font-mono text-sm">{ep.path}</CardTitle>
                          <Badge variant="outline">{ep.tag}</Badge>
                        </div>
                        {canTry && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={testingId === ep.id}
                            onClick={() => void handleTryGet(ep)}
                          >
                            {testingId === ep.id
                              ? t(UI_TEXT.apiDocsTestingBtn)
                              : t(UI_TEXT.apiDocsTryBtn)}
                          </Button>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3 text-sm">
                      <p className="text-muted-foreground">{ep.summary}</p>

                      {ep.parameters.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-medium text-muted-foreground">
                            {t(UI_TEXT.apiDocsParamsLabel)}:
                          </span>
                          {ep.parameters.map((p) => (
                            <Badge key={`${p.in}-${p.name}`} variant="outline" className="font-mono">
                              {p.name} ({p.in})
                            </Badge>
                          ))}
                        </div>
                      )}

                      {ep.responses.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-medium text-muted-foreground">
                            {t(UI_TEXT.apiDocsResponsesLabel)}:
                          </span>
                          {ep.responses.map((r) => (
                            <Badge key={r.code} variant="secondary" className="font-mono">
                              {r.code} {r.description ? `· ${r.description}` : ""}
                            </Badge>
                          ))}
                        </div>
                      )}

                      {result && (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-medium text-muted-foreground">
                              {t(UI_TEXT.apiDocsLiveResponseLabel)}
                            </span>
                            <Badge
                              variant={result.status >= 200 && result.status < 300 ? "secondary" : "destructive"}
                              className={
                                result.status >= 200 && result.status < 300 ? STAT_TONE.healthy : undefined
                              }
                            >
                              HTTP {result.status}
                            </Badge>
                          </div>
                          <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 font-mono text-xs">
                            {result.body}
                          </pre>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </ScrollArea>
        )}
      </main>
    </div>
  )
}

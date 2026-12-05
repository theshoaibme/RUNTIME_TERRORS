import { useEffect, useMemo, useState } from "react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { apiFetch } from "@/lib/api"
import { postBackendAction } from "@/lib/backend-sync"
import {
  SparklineCapsuleBarsCard,
  SparklineDottedAreaCard,
  SparklineMiniLineCard,
  SparklineThresholdCard,
  type SparkPoint,
} from "@/components/ops/SparklineStats"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { TourTarget } from "@/components/ui/tour"
import { toast } from "@/components/ui/toast"

interface PirTimelineEntry {
  timestamp: string
  eventType: string
  actor: string
  note: string
}

interface PirRecord {
  id?: string
  incidentId: string
  serviceId: string
  severity: string
  rootCause: string
  impactSummary: string
  actionItems: string[]
  timeline?: PirTimelineEntry[]
  errorBudgetConsumedPercent?: number
  generatedAt: string
  generatedBy?: string
}

interface CalibrationResponse {
  summary: {
    total: number
    attributionPrecision: number
    correctAbstentionRate: number
    evidencePathValidityRate: number
  }
  records?: Array<{
    id: string
    incidentId: string
    wasCorrect: boolean
    wasAbstention: boolean
    abstentionCorrect: boolean
    evidencePathsValid: boolean
    recordedAt: string
  }>
  corrections: Array<{
    id: string
    incidentId: string
    serviceId: string
    predictedObject: string
    correctedObject: string
    note: string
    createdAt: string
  }>
}

export function PirLearningPage() {
  const { lang, t } = useLanguage()
  const { activeScenario, scenarios, backendConnected, degradedMode, currentUser, refreshFromBackend } = useOps()
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(activeScenario.id)
  const [pir, setPir] = useState<PirRecord | null>(null)
  const [calibration, setCalibration] = useState<CalibrationResponse | null>(null)
  const [generating, setGenerating] = useState(false)

  const targetId =
    selectedIncidentId && selectedIncidentId !== "NONE" && scenarios.some((s) => s.id === selectedIncidentId)
      ? selectedIncidentId
      : activeScenario.id
  const targetScenario = scenarios.find((s) => s.id === targetId) ?? activeScenario
  const hasRealIncident = targetScenario.id !== "NONE"

  useEffect(() => {
    if (!backendConnected) return

    if (hasRealIncident) {
      void apiFetch<{ pir: PirRecord }>(`/incidents/${targetScenario.id}/pir?lang=${lang}`)
        .then((res) => {
          if (res?.pir) setPir(res.pir)
        })
        .catch(() => {
          setPir(null)
        })
    }

    void apiFetch<CalibrationResponse>("/calibration")
      .then((res) => {
        if (res?.summary) setCalibration(res)
      })
      .catch(() => {
        // ignore
      })
  }, [targetScenario.id, hasRealIncident, backendConnected, lang])

  const buildLocalPir = (): PirRecord => ({
    id: `PIR-${targetScenario.id}`,
    incidentId: targetScenario.id,
    serviceId: targetScenario.service,
    severity: targetScenario.severity,
    rootCause: `${targetScenario.attribution.objectKind}/${targetScenario.attribution.objectName}.${targetScenario.attribution.field}`,
    impactSummary: t(targetScenario.plainSummary),
    actionItems: targetScenario.plan.map((p) => t(p.actionName)),
    timeline: targetScenario.history.map((h) => ({
      timestamp: h.timestamp,
      eventType: h.eventType,
      actor: h.actor,
      note: t(h.note),
    })),
    errorBudgetConsumedPercent: targetScenario.budgetConsumedPct,
    generatedAt: new Date().toISOString(),
    generatedBy: currentUser?.email ?? "operator",
  })

  const handleGeneratePir = async () => {
    if (!hasRealIncident) return
    setGenerating(true)
    try {
      if (backendConnected) {
        const res = (await postBackendAction(
          `/incidents/${targetScenario.id}/pir?lang=${lang}`,
          "POST",
          { actor: currentUser?.email }
        )) as { pir: PirRecord }
        if (res?.pir) setPir(res.pir)
        await refreshFromBackend()
      } else {
        setPir(buildLocalPir())
      }
      toast.add({ title: t(UI_TEXT.pirGenerateBtn), type: "success" })
    } catch (err) {
      toast.add({
        title: err instanceof Error ? err.message : t(UI_TEXT.aiTestFail),
        type: "error",
      })
    } finally {
      setGenerating(false)
    }
  }

  const handleDownloadPir = () => {
    if (!hasRealIncident) return
    const activePir = pir ?? buildLocalPir()
    const md = [
      `# ${activePir.id ?? `PIR-${targetScenario.id}`} (${activePir.serviceId})`,
      `- **Severity:** ${activePir.severity}`,
      `- **Generated:** ${activePir.generatedAt}`,
      `- **Root Cause:** ${activePir.rootCause}`,
      `- **Impact:** ${activePir.impactSummary}`,
      `- **Budget Consumed:** ${activePir.errorBudgetConsumedPercent ?? targetScenario.budgetConsumedPct}%`,
      "",
      "## Action Items",
      ...activePir.actionItems.map((item) => `- ${item}`),
      ...(activePir.timeline && activePir.timeline.length > 0
        ? [
            "",
            "## Timeline",
            ...activePir.timeline.map((ev) => `- \`${ev.timestamp}\` **${ev.eventType}** (${ev.actor}): ${ev.note}`),
          ]
        : []),
    ].join("\n")
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${activePir.id ?? `PIR-${targetScenario.id}`}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  const activePir = hasRealIncident ? pir : null
  const precisionPct = Math.round((calibration?.summary.attributionPrecision ?? 1) * 100)
  const abstentionPct = Math.round((calibration?.summary.correctAbstentionRate ?? 1) * 100)
  const evidencePct = Math.round((calibration?.summary.evidencePathValidityRate ?? 1) * 100)
  const totalCalibrations = calibration?.summary.total ?? 0
  const correctionsCount = calibration?.corrections.length ?? 0

  const { precisionSeries, abstentionSeries, evidenceSeries, correctionSeries } = useMemo(() => {
    const recs = calibration?.records ?? []
    if (recs.length >= 2) {
      let okCount = 0
      let absTotal = 0
      let absOk = 0
      let evOk = 0
      const pPts: SparkPoint[] = []
      const aPts: SparkPoint[] = []
      const ePts: SparkPoint[] = []
      recs.forEach((r, idx) => {
        if (r.wasCorrect) okCount++
        if (r.wasAbstention) {
          absTotal++
          if (r.abstentionCorrect) absOk++
        }
        if (r.evidencePathsValid) evOk++
        const label = r.incidentId
        pPts.push({ label, val: Math.round((okCount / (idx + 1)) * 100) })
        aPts.push({ label, val: absTotal > 0 ? Math.round((absOk / absTotal) * 100) : 100 })
        ePts.push({ label, val: Math.round((evOk / (idx + 1)) * 100) })
      })
      const cPts: SparkPoint[] = (calibration?.corrections ?? []).slice(0, 8).map((c, idx) => ({
        label: c.incidentId || `#${idx + 1}`,
        val: idx + 1,
      }))
      return {
        precisionSeries: pPts,
        abstentionSeries: aPts,
        evidenceSeries: ePts,
        correctionSeries: cPts.length >= 2 ? cPts : [{ label: "T-1", val: correctionsCount }, { label: "Now", val: correctionsCount }],
      }
    }
    return {
      precisionSeries: [{ label: "T-1", val: precisionPct }, { label: "Now", val: precisionPct }],
      abstentionSeries: [{ label: "T-1", val: abstentionPct }, { label: "Now", val: abstentionPct }],
      evidenceSeries: [{ label: "T-1", val: evidencePct }, { label: "Now", val: evidencePct }],
      correctionSeries: [{ label: "T-1", val: correctionsCount }, { label: "Now", val: correctionsCount }],
    }
  }, [calibration, precisionPct, abstentionPct, evidencePct, correctionsCount])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.pirPageTitle)}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {scenarios.length > 1 && (
            <Select value={targetScenario.id} onValueChange={(v) => v && setSelectedIncidentId(v)}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {scenarios.map((sc) => (
                  <SelectItem key={sc.id} value={sc.id}>
                    {sc.id} ({sc.service})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={!hasRealIncident}
            onClick={handleDownloadPir}
          >
            {t(UI_TEXT.pirDownloadBtn)}
          </Button>
          <Button
            size="sm"
            disabled={!hasRealIncident || degradedMode || generating}
            onClick={() => void handleGeneratePir()}
          >
            {t(UI_TEXT.pirGenerateBtn)}
          </Button>
        </div>
      </div>

      {/* PIR Summary Card */}
      <TourTarget tourId="pir-summary">
        {!hasRealIncident ? (
          <Card>
            <CardContent className="py-8">
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>{t(UI_TEXT.pirEmptyTitle)}</EmptyTitle>
                  <EmptyDescription>{t(UI_TEXT.pirEmptyDesc)}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">
                  {targetScenario.id} — {targetScenario.service}
                </CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  {activePir?.id && <Badge variant="outline">{activePir.id}</Badge>}
                  <Badge variant="outline" className="tabular-nums">
                    {t(UI_TEXT.pirBudgetConsumedLabel)}:{" "}
                    {activePir?.errorBudgetConsumedPercent ?? targetScenario.budgetConsumedPct}%
                  </Badge>
                  <Badge variant={targetScenario.severity === "SEV-1" ? "destructive" : "secondary"}>
                    {activePir?.severity ?? targetScenario.severity}
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 text-sm">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="flex flex-col gap-1 rounded-lg bg-muted/40 p-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t(UI_TEXT.pirRootCauseLabel)}
                  </span>
                  <span className="font-mono text-xs font-medium text-foreground">
                    {activePir?.rootCause ??
                      `${targetScenario.attribution.objectKind}/${targetScenario.attribution.objectName}`}
                  </span>
                </div>
                <div className="flex flex-col gap-1 rounded-lg bg-muted/40 p-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t(UI_TEXT.pirImpactLabel)}
                  </span>
                  <span className="text-xs font-medium text-foreground">
                    {activePir?.impactSummary ?? t(targetScenario.plainSummary)}
                  </span>
                </div>
              </div>

              {activePir?.actionItems && activePir.actionItems.length > 0 && (
                <div className="flex flex-col gap-1.5 rounded-lg bg-muted/40 p-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t(UI_TEXT.pirActionItemsLabel)}
                  </span>
                  <ul className="list-disc space-y-1 pl-4 text-xs text-foreground">
                    {activePir.actionItems.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activePir?.timeline && activePir.timeline.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t(UI_TEXT.pirTimelineTitle)}
                  </span>
                  <Table containerClassName="max-h-60">
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t(UI_TEXT.tableTime)}</TableHead>
                        <TableHead>{t(UI_TEXT.tableEvent)}</TableHead>
                        <TableHead>{t(UI_TEXT.tableWhat)}</TableHead>
                        <TableHead>{t(UI_TEXT.tableWho)}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {activePir.timeline
                        .filter((ev, idx, arr) => {
                          if (ev.eventType !== "pir_generated") return true
                          return (
                            arr.findIndex(
                              (x) =>
                                x.eventType === ev.eventType &&
                                x.actor === ev.actor &&
                                x.note === ev.note
                            ) === idx
                          )
                        })
                        .map((ev, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground tabular-nums">
                              {new Date(ev.timestamp).toLocaleTimeString(
                                lang === "bn" ? "bn-BD" : "en-US",
                                {
                                  hour12: false,
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  second: "2-digit",
                                  timeZone: "Asia/Dhaka",
                                }
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <Badge variant="outline" className="font-mono text-[10px]">
                                {ev.eventType}
                              </Badge>
                            </TableCell>
                            <TableCell className="whitespace-normal text-xs text-muted-foreground">
                              {ev.note}
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-mono text-xs">
                              {ev.actor}
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
            {activePir?.generatedAt && (
              <CardFooter className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                <div className="flex items-center gap-2">
                  <span>{t(UI_TEXT.pirGeneratedAtLabel)}:</span>
                  <Badge variant="outline" className="font-mono text-xs">
                    {new Date(activePir.generatedAt).toLocaleString(
                      lang === "bn" ? "bn-BD" : "en-US",
                      {
                        year: "numeric",
                        month: "short",
                        day: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                        hour12: false,
                        timeZone: "Asia/Dhaka",
                      }
                    )}
                  </Badge>
                </div>
                {activePir.generatedBy && (
                  <span className="font-mono text-xs">{activePir.generatedBy}</span>
                )}
              </CardFooter>
            )}
          </Card>
        )}
      </TourTarget>

      {/* AI Calibration Sparkline Metrics (R14) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SparklineMiniLineCard
          label={t(UI_TEXT.pirCalibrationTitle)}
          value={`${precisionPct}%`}
          caption={`${t(UI_TEXT.pirTotalPredictions)}: ${totalCalibrations}`}
          data={precisionSeries}
          strokeColor={precisionPct >= 80 ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 25)"}
          badge={{
            label: t(UI_TEXT.pirPrecisionLabel),
            tone: precisionPct >= 80 ? "healthy" : "critical",
            pulse: precisionPct >= 80,
          }}
        />
        <SparklineDottedAreaCard
          id="pir-abstention"
          label={t(UI_TEXT.pirAbstentionLabel)}
          value={`${abstentionPct}%`}
          footnote={`${t(UI_TEXT.pirTotalPredictions)}: ${totalCalibrations}`}
          data={abstentionSeries}
          color={abstentionPct >= 80 ? "oklch(0.62 0.19 255)" : "oklch(0.75 0.16 70)"}
          badge={{
            label: `${abstentionPct}%`,
            tone: abstentionPct >= 80 ? "healthy" : "warning",
          }}
        />
        <SparklineThresholdCard
          id="pir-evidence"
          label={t(UI_TEXT.pirEvidenceValidityLabel)}
          value={`${evidencePct}%`}
          footnote={`${t(UI_TEXT.statTargetLabel)}: 100%`}
          threshold={90}
          data={evidenceSeries}
          color={evidencePct >= 90 ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 25)"}
          badge={{
            label: `${evidencePct}%`,
            tone: evidencePct >= 90 ? "healthy" : "critical",
          }}
        />
        <SparklineCapsuleBarsCard
          label={t(UI_TEXT.pirCorrectionsTitle)}
          value={String(correctionsCount)}
          footnote={`${t(UI_TEXT.pirTotalPredictions)}: ${totalCalibrations}`}
          data={correctionSeries}
          color={correctionsCount === 0 ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 300)"}
          badge={{
            label: String(correctionsCount),
            tone: correctionsCount === 0 ? "healthy" : "warning",
          }}
        />
      </div>

      {/* Operator Corrections Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.pirCorrectionsTitle)}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {(calibration?.corrections ?? []).length === 0 ? (
            <Empty className="py-6">
              <EmptyHeader>
                <EmptyTitle>{t(UI_TEXT.pirCorrectionsTitle)}</EmptyTitle>
                <EmptyDescription>{t(UI_TEXT.pirCorrectionsEmptyDesc)}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t(UI_TEXT.tableIncident)}</TableHead>
                  <TableHead>{t(UI_TEXT.tableService)}</TableHead>
                  <TableHead>{t(UI_TEXT.pirPredictedLabel)}</TableHead>
                  <TableHead>{t(UI_TEXT.tableWho)}</TableHead>
                  <TableHead>{t(UI_TEXT.noteLabel)}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(calibration?.corrections ?? []).map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-xs">{c.incidentId}</TableCell>
                    <TableCell>{c.serviceId}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {c.predictedObject}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{c.correctedObject}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{c.note}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

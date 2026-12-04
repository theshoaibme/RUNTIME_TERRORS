import { useEffect, useState } from "react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { apiFetch } from "@/lib/api"
import { postBackendAction } from "@/lib/backend-sync"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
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

interface PirRecord {
  id?: string
  incidentId: string
  serviceId: string
  severity: string
  rootCause: string
  impactSummary: string
  actionItems: string[]
  generatedAt: string
  generatedBy?: string
}

interface CalibrationResponse {
  summary: {
    total: number
    correct: number
    precision: number
  }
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
  const { activeScenario, backendConnected, degradedMode, currentUser, refreshFromBackend } = useOps()
  const [pir, setPir] = useState<PirRecord | null>(null)
  const [calibration, setCalibration] = useState<CalibrationResponse | null>(null)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    if (!backendConnected) return
    void apiFetch<{ pir: PirRecord }>(`/incidents/${activeScenario.id}/pir?lang=${lang}`)
      .then((res) => {
        if (res?.pir) setPir(res.pir)
      })
      .catch(() => {
        setPir(null)
      })

    void apiFetch<CalibrationResponse>("/calibration")
      .then((res) => {
        if (res?.summary) setCalibration(res)
      })
      .catch(() => {
        // ignore
      })
  }, [activeScenario.id, backendConnected, lang])

  const buildLocalPir = (): PirRecord => ({
    id: `PIR-${activeScenario.id}`,
    incidentId: activeScenario.id,
    serviceId: activeScenario.service,
    severity: activeScenario.severity,
    rootCause: `${activeScenario.attribution.objectKind}/${activeScenario.attribution.objectName}.${activeScenario.attribution.field}`,
    impactSummary: t(activeScenario.plainSummary),
    actionItems: activeScenario.plan.map((p) => t(p.actionName)),
    generatedAt: new Date().toISOString(),
    generatedBy: currentUser?.email ?? "operator",
  })

  const handleGeneratePir = async () => {
    setGenerating(true)
    try {
      if (backendConnected) {
        const res = (await postBackendAction(
          `/incidents/${activeScenario.id}/pir?lang=${lang}`,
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
    const activePir = pir ?? buildLocalPir()
    const md = [
      `# ${activePir.id ?? `PIR-${activeScenario.id}`} (${activePir.serviceId})`,
      `- **Severity:** ${activePir.severity}`,
      `- **Generated:** ${activePir.generatedAt}`,
      `- **Root Cause:** ${activePir.rootCause}`,
      `- **Impact:** ${activePir.impactSummary}`,
      "",
      "## Action Items",
      ...activePir.actionItems.map((item) => `- ${item}`),
    ].join("\n")
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${activePir.id ?? `PIR-${activeScenario.id}`}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.pirPageTitle)}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={handleDownloadPir}
          >
            {t(UI_TEXT.pirDownloadBtn)}
          </Button>
          <Button
            size="sm"
            disabled={degradedMode || generating}
            onClick={() => void handleGeneratePir()}
          >
            {t(UI_TEXT.pirGenerateBtn)}
          </Button>
        </div>
      </div>

      {/* PIR Summary Card */}
      <TourTarget tourId="pir-summary">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">
                {activeScenario.id} — {activeScenario.service}
              </CardTitle>
              <div className="flex items-center gap-2">
                {pir?.id && <Badge variant="outline">{pir.id}</Badge>}
                <Badge variant={activeScenario.severity === "SEV-1" ? "destructive" : "secondary"}>
                  {pir?.severity ?? activeScenario.severity}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div>
              <span className="font-medium">{t(UI_TEXT.pirRootCauseLabel)}: </span>
              <span className="text-muted-foreground">
                {pir?.rootCause ??
                  `${activeScenario.attribution.objectKind}/${activeScenario.attribution.objectName}`}
              </span>
            </div>
            <div>
              <span className="font-medium">{t(UI_TEXT.pirImpactLabel)}: </span>
              <span className="text-muted-foreground">
                {pir?.impactSummary ?? t(activeScenario.plainSummary)}
              </span>
            </div>
            {pir?.actionItems && pir.actionItems.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="font-medium">{t(UI_TEXT.pirActionItemsLabel)}:</span>
                <ul className="list-disc pl-5 text-xs text-muted-foreground">
                  {pir.actionItems.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
          {pir?.generatedAt && (
            <CardFooter className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
              <span>{t(UI_TEXT.pirGeneratedAtLabel)}:</span>
              <Badge variant="outline" className="font-mono text-xs">
                {pir.generatedAt}
              </Badge>
            </CardFooter>
          )}
        </Card>
      </TourTarget>

      {/* AI Calibration Precision (R14) */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-base">{t(UI_TEXT.pirCalibrationTitle)}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1 text-xs text-muted-foreground tabular-nums">
            <div className="flex items-center gap-2 text-2xl font-semibold text-foreground">
              {Math.round((calibration?.summary.precision ?? 1) * 100)}%
              <Badge variant="secondary" className={STAT_TONE.healthy}>
                {t(UI_TEXT.pirPrecisionLabel)}
              </Badge>
            </div>
            <div>
              {t(UI_TEXT.pirTotalPredictions)}: {calibration?.summary.correct ?? 0} /{" "}
              {calibration?.summary.total ?? 0}
            </div>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-base">{t(UI_TEXT.pirCorrectionsTitle)}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold tabular-nums">
            {calibration?.corrections.length ?? 0}
          </CardContent>
        </Card>
      </div>

      {/* Operator Corrections Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.pirCorrectionsTitle)}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t(UI_TEXT.tableIncident)}</TableHead>
                <TableHead>{t(UI_TEXT.tableService)}</TableHead>
                <TableHead>AI</TableHead>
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
        </CardContent>
      </Card>
    </div>
  )
}

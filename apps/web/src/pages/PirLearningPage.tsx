import { useEffect, useState } from "react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { apiFetch } from "@/lib/api"
import { postBackendAction } from "@/lib/backend-sync"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
  incidentId: string
  serviceId: string
  severity: string
  rootCause: string
  impactSummary: string
  actionItems: string[]
  generatedAt: string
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
  const { activeScenario, backendConnected, degradedMode } = useOps()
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

  const handleGeneratePir = async () => {
    setGenerating(true)
    try {
      const res = (await postBackendAction(
        `/incidents/${activeScenario.id}/pir?lang=${lang}`,
        "POST",
        {}
      )) as { pir: PirRecord }
      if (res?.pir) setPir(res.pir)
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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.pirPageTitle)}</h1>
        <Button
          size="sm"
          disabled={degradedMode || generating}
          onClick={() => void handleGeneratePir()}
        >
          {t(UI_TEXT.pirGenerateBtn)}
        </Button>
      </div>

      {/* PIR Summary Card */}
      <TourTarget tourId="pir-summary">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">
                {activeScenario.id} — {activeScenario.service}
              </CardTitle>
              <Badge variant={activeScenario.severity === "SEV-1" ? "destructive" : "secondary"}>
                {pir?.severity ?? activeScenario.severity}
              </Badge>
            </div>
            <CardDescription>{t(activeScenario.title)}</CardDescription>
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
        </Card>
      </TourTarget>

      {/* AI Calibration Precision (R14) */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardDescription>{t(UI_TEXT.pirCalibrationTitle)}</CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl tabular-nums">
              {Math.round((calibration?.summary.precision ?? 1) * 100)}%
              <Badge variant="secondary" className={STAT_TONE.healthy}>
                {t(UI_TEXT.pirPrecisionLabel)}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground tabular-nums">
            {t(UI_TEXT.pirTotalPredictions)}: {calibration?.summary.correct ?? 0} /{" "}
            {calibration?.summary.total ?? 0}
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
                <TableHead>Incident</TableHead>
                <TableHead>{t(UI_TEXT.tableService)}</TableHead>
                <TableHead>AI</TableHead>
                <TableHead>Operator</TableHead>
                <TableHead>{t(UI_TEXT.noteLabel)}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(calibration?.corrections ?? []).map((corr) => (
                <TableRow key={corr.id}>
                  <TableCell className="font-mono text-xs">{corr.incidentId}</TableCell>
                  <TableCell>{corr.serviceId}</TableCell>
                  <TableCell className="font-mono text-xs">{corr.predictedObject}</TableCell>
                  <TableCell className="font-mono text-xs">{corr.correctedObject}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{corr.note}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

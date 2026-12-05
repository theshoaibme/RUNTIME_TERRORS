import { useEffect, useState } from "react"
import { AlertTriangleIcon, XCircleIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { hasPermission } from "@/lib/routes"
import { fetchRevisions, type ChangeRevisionItem } from "@/lib/backend-sync"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import {
  Trace,
  TraceDescription,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import { STAT_TONE } from "@/lib/status-styles"
import {
  SparklineCapsuleBarsCard,
  SparklineDottedAreaCard,
  SparklineLollipopCard,
  SparklineSmoothAreaCard,
} from "@/components/ops/SparklineStats"
import { TourTarget } from "@/components/ui/tour"

export function AttributionPage() {
  const { t } = useLanguage()
  const { activeScenario, backendConnected, degradedMode, role, correctAttribution, declineAttribution, setActiveNav } = useOps()
  const canCorrect = !degradedMode && hasPermission(role, "incident:propose")
  const attr = activeScenario.attribution

  const [open, setOpen] = useState(false)
  const [declineOpen, setDeclineOpen] = useState(false)
  const [prevScenarioId, setPrevScenarioId] = useState(activeScenario.id)
  const [objKind, setObjKind] = useState(attr.objectKind)
  const [objName, setObjName] = useState(attr.objectName)
  const [field, setField] = useState(attr.field)
  const [prevVal, setPrevVal] = useState(attr.previousValue)
  const [currVal, setCurrVal] = useState(attr.currentValue)
  const [note, setNote] = useState("")
  const [declineReason, setDeclineReason] = useState("")
  const [revisions, setRevisions] = useState<ChangeRevisionItem[]>([])

  useEffect(() => {
    if (!backendConnected) return
    let cancelled = false
    fetchRevisions(activeScenario.code)
      .then((rows) => {
        if (!cancelled) setRevisions(rows)
      })
      .catch(() => {
        // fallback handled below
      })
    return () => {
      cancelled = true
    }
  }, [activeScenario.code, backendConnected])

  const displayRevisions: ChangeRevisionItem[] =
    backendConnected && revisions.length > 0
      ? revisions
      : attr.hasCause
        ? [
            {
              id: `REV-${activeScenario.code}`,
              source: "gitops",
              object_kind: attr.objectKind,
              object_name: attr.objectName,
              field: attr.field,
              previous_value: attr.previousValue,
              current_value: attr.currentValue,
              commit_sha: attr.commitSha,
              author: attr.author,
              committed_at: attr.committedAt,
              message: t(attr.plainReason),
              is_emergency: false,
            },
          ]
        : []

  if (prevScenarioId !== activeScenario.id) {
    setPrevScenarioId(activeScenario.id)
    setObjKind(attr.objectKind)
    setObjName(attr.objectName)
    setField(attr.field)
    setPrevVal(attr.previousValue)
    setCurrVal(attr.currentValue)
    setNote("")
    setDeclineReason("")
  }

  const handleSave = () => {
    if (!objName.trim() || !field.trim()) return
    correctAttribution(objName.trim(), field.trim(), note.trim() || attr.commitSha, {
      objectKind: objKind.trim(),
      previousValue: prevVal.trim(),
      currentValue: currVal.trim(),
    })
    setOpen(false)
    setNote("")
  }

  const handleDecline = () => {
    if (!declineReason.trim()) return
    declineAttribution(declineReason.trim())
    setDeclineOpen(false)
    setDeclineReason("")
  }

  const diffRaw = `${attr.field}: ${attr.previousValue} -> ${attr.currentValue}`
  const evidenceCount = [attr.evidenceMetric, attr.evidenceLog, attr.evidenceTrace].filter(Boolean).length
  const confidencePct = attr.hasCause
    ? Math.max(40, Math.min(98, 65 + evidenceCount * 10 - (attr.missingEvidenceGaps?.length ?? 0) * 15))
    : 25

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.attrTitle)}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setActiveNav("recovery")}>
            {t(UI_TEXT.navRecovery)}
          </Button>
          {canCorrect && (
          <>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger render={<Button variant="outline" size="sm" />}>
              {t(UI_TEXT.correctCauseBtn)}
            </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t(UI_TEXT.correctCauseBtn)}</DialogTitle>
              <DialogDescription>{t(UI_TEXT.editCauseDialogDesc)}</DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="corr-kind">{t(UI_TEXT.objectKindLabel)}</FieldLabel>
                <Input
                  id="corr-kind"
                  value={objKind}
                  onChange={(e) => setObjKind(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="corr-obj">{t(UI_TEXT.objectNameLabel)}</FieldLabel>
                <Input
                  id="corr-obj"
                  value={objName}
                  onChange={(e) => setObjName(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="corr-field">{t(UI_TEXT.fieldLabel)}</FieldLabel>
                <Input
                  id="corr-field"
                  value={field}
                  onChange={(e) => setField(e.target.value)}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="corr-prev">{t(UI_TEXT.previousValueLabel)}</FieldLabel>
                  <Input
                    id="corr-prev"
                    value={prevVal}
                    onChange={(e) => setPrevVal(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="corr-curr">{t(UI_TEXT.currentValueLabel)}</FieldLabel>
                  <Input
                    id="corr-curr"
                    value={currVal}
                    onChange={(e) => setCurrVal(e.target.value)}
                  />
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="corr-note">{t(UI_TEXT.noteLabel)}</FieldLabel>
                <Textarea
                  id="corr-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t(UI_TEXT.cancel)}
              </Button>
              <Button onClick={handleSave}>{t(UI_TEXT.saveLabel)}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={declineOpen} onOpenChange={setDeclineOpen}>
          <DialogTrigger render={<Button variant="destructive" size="sm" />}>
            {t(UI_TEXT.declineCauseBtn)}
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t(UI_TEXT.declineCauseBtn)}</DialogTitle>
              <DialogDescription>{t(UI_TEXT.declineCauseDialogDesc)}</DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="decline-reason">{t(UI_TEXT.declineReasonLabel)}</FieldLabel>
                <Textarea
                  id="decline-reason"
                  value={declineReason}
                  onChange={(e) => setDeclineReason(e.target.value)}
                />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeclineOpen(false)}>
                {t(UI_TEXT.cancel)}
              </Button>
              <Button variant="destructive" onClick={handleDecline}>
                {t(UI_TEXT.declineCauseBtn)}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        </>
        )}
        </div>
      </div>

      {/* ReUI Sparkline Attribution Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SparklineSmoothAreaCard
          id="attr-conf"
          label={t(UI_TEXT.statConfidenceLabel)}
          value={`${confidencePct}%`}
          color={attr.hasCause ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 25)"}
          data={[
            { label: "Metric", val: attr.evidenceMetric ? 90 : 20 },
            { label: "Log", val: attr.evidenceLog ? 95 : 25 },
            { label: "Trace", val: attr.evidenceTrace ? confidencePct : 30 },
          ]}
          badge={{
            label: attr.hasCause ? activeScenario.severity : t(UI_TEXT.abstainLabel),
            tone: attr.hasCause ? "healthy" : "critical",
          }}
        />
        <SparklineCapsuleBarsCard
          label={t(UI_TEXT.statEvidenceLabel)}
          value={String(evidenceCount)}
          footnote={activeScenario.service}
          color="oklch(0.62 0.19 255)"
          data={[
            { label: t(UI_TEXT.statEvidenceLabel), val: evidenceCount },
            { label: t(UI_TEXT.statRuledOutLabel), val: attr.ruledOut.length },
            { label: t(UI_TEXT.statRoutesLabel), val: activeScenario.affectedRoutes.length },
          ]}
          badge={{ label: activeScenario.service, tone: "neutral" }}
        />
        <SparklineLollipopCard
          label={t(UI_TEXT.statChangeWindowLabel)}
          value={attr.commitSha ? attr.commitSha.slice(0, 8) : "—"}
          calloutLeft={attr.author || t(UI_TEXT.systemActorLabel)}
          calloutRight={attr.committedAt || "—"}
          color="oklch(0.75 0.16 70)"
          points={[1, evidenceCount, attr.ruledOut.length, activeScenario.affectedRoutes.length]}
          badge={{ label: attr.objectName || "—", tone: "neutral" }}
        />
        <SparklineDottedAreaCard
          id="attr-routes"
          label={t(UI_TEXT.statRoutesLabel)}
          value={String(activeScenario.affectedRoutes.length)}
          footnote={`${activeScenario.budgetConsumedPct}%`}
          color={activeScenario.severity === "SEV-1" ? "oklch(0.62 0.22 25)" : "oklch(0.75 0.16 70)"}
          data={[
            { label: "T-3", val: 1 },
            { label: "T-2", val: activeScenario.affectedRoutes.length },
            { label: "T-1", val: activeScenario.affectedRoutes.length },
          ]}
          badge={{
            label: activeScenario.severity,
            tone: activeScenario.severity === "SEV-1" ? "critical" : "warning",
          }}
        />
      </div>

      {/* Explicit AI-Failure / Degraded Mode Banner */}
      {degradedMode && (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>{t(UI_TEXT.aiUnavailableTitle)}</AlertTitle>
          <AlertDescription>{t(UI_TEXT.aiUnavailableDesc)}</AlertDescription>
        </Alert>
      )}

      {/* Main Cause Table or Insufficient Evidence */}
      <TourTarget tourId="attribution-cause">
      {!attr.hasCause ||
      activeScenario.status === "NEEDS_REVIEW" ||
      attr.objectName === "-" ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>{t(UI_TEXT.insufficientEvidenceTitle)}</AlertTitle>
          <AlertDescription className="flex flex-wrap gap-2 pt-1">
            {attr.missingEvidenceGaps?.map((gap, i) => (
              <Badge key={i} variant="outline" className="font-mono text-xs">
                {gap}
              </Badge>
            ))}
          </AlertDescription>
        </Alert>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">{t(UI_TEXT.attrTitle)}</CardTitle>
              <Badge variant="secondary" className={STAT_TONE.healthy}>
                {confidencePct}%
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t(UI_TEXT.objectNameLabel)}</TableHead>
                  <TableHead>{t(UI_TEXT.fieldLabel)}</TableHead>
                  <TableHead>{t(UI_TEXT.revisionsFieldDiffLabel)}</TableHead>
                  <TableHead>{t(UI_TEXT.tableWho)}</TableHead>
                  <TableHead>{t(UI_TEXT.statRoutesLabel)}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-mono text-sm whitespace-nowrap">
                    {attr.objectKind}/{attr.objectName}
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {attr.field}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline">{attr.previousValue}</Badge>
                      <span>→</span>
                      <Badge variant="destructive">{attr.currentValue}</Badge>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {attr.author || t(UI_TEXT.systemActorLabel)} · {attr.committedAt || "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {activeScenario.affectedRoutes.map((route) => (
                        <Badge key={route} variant="secondary">
                          {route}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      </TourTarget>

      {/* Responsive Split-Pane Attribution & Evidence */}
      <TourTarget tourId="attribution-evidence" className="grid gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <CodeBlock size="sm">
            <CodeBlockHeader>
              <CodeBlockTitle>{t(UI_TEXT.configDiffTitle)}</CodeBlockTitle>
              <CodeBlockActions>
                <CodeBlockCopyButton value={diffRaw} />
              </CodeBlockActions>
            </CodeBlockHeader>
            <CodeBlockContent>
              <CodeBlockLine variant="removed">
                {attr.field}: {attr.previousValue}
              </CodeBlockLine>
              <CodeBlockLine variant="added">
                {attr.field}: {attr.currentValue}
              </CodeBlockLine>
            </CodeBlockContent>
          </CodeBlock>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t(UI_TEXT.ruledOutTitle)}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {attr.ruledOut.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2 text-sm text-muted-foreground">
                  <XCircleIcon className="shrink-0" />
                  <span>{t(item)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t(UI_TEXT.evidenceLinksTitle)}</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="metric">
              <TabsList className="h-auto flex-wrap gap-1 p-1">
                <TabsTrigger value="metric" className="gap-1.5">
                  <span>{t(UI_TEXT.tabMetric)}</span>
                  <Badge variant="secondary" className="tabular-nums">
                    {attr.evidenceMetric ? "✓" : "—"}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="log" className="gap-1.5">
                  <span>{t(UI_TEXT.tabLog)}</span>
                  <Badge variant="secondary" className="tabular-nums">
                    {attr.evidenceLog ? "✓" : "—"}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="trace" className="gap-1.5">
                  <span>{t(UI_TEXT.tabTrace)}</span>
                  <Badge variant="secondary" className="tabular-nums">
                    {attr.evidenceTrace ? "✓" : "—"}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="query" className="gap-1.5">
                  <span>{t(UI_TEXT.tabQuery)}</span>
                  <Badge variant="secondary" className="tabular-nums">
                    {attr.evidenceQuery ? "✓" : "—"}
                  </Badge>
                </TabsTrigger>
              </TabsList>
              <TabsContent value="metric" className="flex flex-col gap-2">
                {attr.evidenceMetric ? (
                  <CodeBlock size="sm">
                    <CodeBlockContent>
                      <CodeBlockLine>{attr.evidenceMetric}</CodeBlockLine>
                    </CodeBlockContent>
                  </CodeBlock>
                ) : (
                  <p className="py-2 text-sm text-muted-foreground">
                    {t(UI_TEXT.insufficientEvidenceTitle)}
                  </p>
                )}
                <Button size="sm" variant="outline" className="w-fit" onClick={() => setActiveNav("observability")}>
                  {t(UI_TEXT.openObservabilityBtn)}
                </Button>
              </TabsContent>
              <TabsContent value="log" className="flex flex-col gap-2">
                {attr.evidenceLog ? (
                  <CodeBlock size="sm">
                    <CodeBlockContent>
                      <CodeBlockLine>{attr.evidenceLog}</CodeBlockLine>
                    </CodeBlockContent>
                  </CodeBlock>
                ) : (
                  <p className="py-2 text-sm text-muted-foreground">
                    {t(UI_TEXT.insufficientEvidenceTitle)}
                  </p>
                )}
                <Button size="sm" variant="outline" className="w-fit" onClick={() => setActiveNav("logs")}>
                  {t(UI_TEXT.openLogsBtn)}
                </Button>
              </TabsContent>
              <TabsContent value="trace">
                {attr.evidenceTrace ? (
                  <Trace className="pt-2">
                    <TraceLine status="error">
                      <TraceTitle>{attr.evidenceTrace}</TraceTitle>
                      <TraceDescription>{attr.commitSha}</TraceDescription>
                    </TraceLine>
                  </Trace>
                ) : (
                  <p className="py-2 text-sm text-muted-foreground">
                    {t(UI_TEXT.insufficientEvidenceTitle)}
                  </p>
                )}
              </TabsContent>
              <TabsContent value="query">
                {attr.evidenceQuery ? (
                  <CodeBlock size="sm">
                    <CodeBlockHeader>
                      <CodeBlockActions>
                        <CodeBlockCopyButton value={attr.evidenceQuery} />
                      </CodeBlockActions>
                    </CodeBlockHeader>
                    <CodeBlockContent>
                      <CodeBlockLine>{attr.evidenceQuery}</CodeBlockLine>
                    </CodeBlockContent>
                  </CodeBlock>
                ) : (
                  <p className="py-2 text-sm text-muted-foreground">
                    {t(UI_TEXT.insufficientEvidenceTitle)}
                  </p>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </TourTarget>

      {/* Git & Change Revisions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.revisionsTitle)}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {displayRevisions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t(UI_TEXT.revisionsEmptyLabel)}</p>
          ) : (
            <Table className="w-full">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-36">{t(UI_TEXT.revisionsCommitLabel)}</TableHead>
                  <TableHead className="w-48">{t(UI_TEXT.objectNameLabel)}</TableHead>
                  <TableHead>{t(UI_TEXT.revisionsFieldDiffLabel)}</TableHead>
                  <TableHead className="w-36">{t(UI_TEXT.tableWho)}</TableHead>
                  <TableHead className="w-40">{t(UI_TEXT.tableTime)}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayRevisions.map((rev) => (
                  <TableRow key={rev.id}>
                    <TableCell className="font-mono text-sm whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline">{rev.source}</Badge>
                        <span>{rev.commit_sha ? rev.commit_sha.slice(0, 8) : "—"}</span>
                      </div>
                    </TableCell>
                    <TableCell className="truncate font-mono text-sm">
                      {rev.object_kind}/{rev.object_name}
                    </TableCell>
                    <TableCell className="whitespace-normal break-words font-mono text-sm">
                      {rev.field}: {rev.previous_value} → {rev.current_value}
                    </TableCell>
                    <TableCell className="truncate text-sm">
                      {rev.author || t(UI_TEXT.systemActorLabel)}
                    </TableCell>
                    <TableCell className="truncate font-mono text-sm tabular-nums">
                      {rev.committed_at}
                    </TableCell>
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

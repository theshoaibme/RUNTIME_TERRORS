import { useState } from "react"
import { AlertTriangleIcon, CheckCircle2Icon, XCircleIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { hasPermission } from "@/lib/routes"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
  StatProgressCard,
  StatSegmentedCard,
  StatSplitCard,
  StatTrendCard,
} from "@/components/ops/StatCards"
import { TourTarget } from "@/components/ui/tour"

export function AttributionPage() {
  const { t } = useLanguage()
  const { activeScenario, degradedMode, role, correctAttribution } = useOps()
  const canCorrect = !degradedMode && hasPermission(role, "incident:propose")
  const attr = activeScenario.attribution

  const [open, setOpen] = useState(false)
  const [objName, setObjName] = useState(attr.objectName)
  const [field, setField] = useState(attr.field)
  const [note, setNote] = useState("")

  const handleSave = () => {
    if (!objName.trim() || !field.trim()) return
    correctAttribution(objName.trim(), field.trim(), note.trim() || attr.commitSha)
    setOpen(false)
    setNote("")
  }

  const diffRaw = `${attr.field}: ${attr.previousValue} -> ${attr.currentValue}`
  const evidenceCount = [attr.evidenceMetric, attr.evidenceLog, attr.evidenceTrace].filter(Boolean).length
  const confidencePct = attr.hasCause
    ? Math.max(40, Math.min(98, 65 + evidenceCount * 10 - (attr.missingEvidenceGaps?.length ?? 0) * 15))
    : 25

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.attrTitle)}</h1>
        {canCorrect && (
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
        )}
      </div>

      {/* ReUI Attribution Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatProgressCard
          label={t(UI_TEXT.statConfidenceLabel)}
          value={`${confidencePct}%`}
          percent={confidencePct}
          captionLeft={`${t(UI_TEXT.statEvidenceLabel)}: ${evidenceCount}/3`}
          captionRight={attr.objectKind || "—"}
          badge={{
            label: attr.hasCause ? activeScenario.severity : "ABSTAIN",
            variant: attr.hasCause ? "secondary" : "destructive",
            className: attr.hasCause ? STAT_TONE.healthy : undefined,
          }}
        />
        <StatSplitCard
          label={t(UI_TEXT.statEvidenceLabel)}
          value={String(evidenceCount)}
          badge={{ label: activeScenario.service, variant: "outline" }}
          items={[
            { label: t(UI_TEXT.statEvidenceLabel), value: String(evidenceCount) },
            { label: t(UI_TEXT.statRuledOutLabel), value: String(attr.ruledOut.length) },
            { label: t(UI_TEXT.statRoutesLabel), value: String(activeScenario.affectedRoutes.length) },
            { label: t(UI_TEXT.statConsumedLabel), value: `${activeScenario.budgetConsumedPct}%` },
          ]}
        />
        <StatTrendCard
          label={t(UI_TEXT.statChangeWindowLabel)}
          value={attr.commitSha ? attr.commitSha.slice(0, 8) : "—"}
          footnote={`${attr.author || "system"} · ${attr.committedAt || "—"}`}
          badge={{ label: attr.objectName || "—", variant: "secondary" }}
        />
        <StatSegmentedCard
          label={t(UI_TEXT.statRoutesLabel)}
          value={String(activeScenario.affectedRoutes.length)}
          badge={{ label: activeScenario.severity, variant: activeScenario.severity === "SEV-1" ? "destructive" : "secondary" }}
          segments={[
            { label: t(UI_TEXT.statEvidenceLabel), count: evidenceCount, colorClass: "bg-emerald-500" },
            { label: t(UI_TEXT.statRuledOutLabel), count: attr.ruledOut.length, colorClass: "bg-blue-500" },
            { label: t(UI_TEXT.statRoutesLabel), count: activeScenario.affectedRoutes.length, colorClass: "bg-amber-500" },
          ]}
        />
      </div>

      {/* Main Cause Summary or Insufficient Evidence */}
      <TourTarget tourId="attribution-cause">
      {!attr.hasCause ||
      activeScenario.status === "NEEDS_REVIEW" ||
      attr.objectName === "-" ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>{t(UI_TEXT.insufficientEvidenceTitle)}</AlertTitle>
          <AlertDescription className="flex flex-col gap-1">
            <span>{t(attr.plainReason)}</span>
            {attr.missingEvidenceGaps?.map((gap, i) => (
              <span key={i} className="text-xs font-mono">
                • {gap}
              </span>
            ))}
          </AlertDescription>
        </Alert>
      ) : (
        <Alert>
          <CheckCircle2Icon />
          <AlertTitle>
            {attr.objectKind}/{attr.objectName} ({attr.field})
          </AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            <span>{t(attr.plainReason)}</span>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="outline">{attr.previousValue}</Badge>
              <span>→</span>
              <Badge variant="destructive">{attr.currentValue}</Badge>
              <span className="text-muted-foreground">
                • {attr.author} ({attr.committedAt})
              </span>
              {activeScenario.affectedRoutes.map((route) => (
                <Badge key={route} variant="secondary">
                  {route}
                </Badge>
              ))}
            </div>
          </AlertDescription>
        </Alert>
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
              <TabsList>
                <TabsTrigger value="metric">{t(UI_TEXT.tabMetric)}</TabsTrigger>
                <TabsTrigger value="log">{t(UI_TEXT.tabLog)}</TabsTrigger>
                <TabsTrigger value="trace">{t(UI_TEXT.tabTrace)}</TabsTrigger>
                <TabsTrigger value="query">{t(UI_TEXT.tabQuery)}</TabsTrigger>
              </TabsList>
              <TabsContent value="metric">
                <CodeBlock size="sm">
                  <CodeBlockContent>
                    <CodeBlockLine>{attr.evidenceMetric}</CodeBlockLine>
                  </CodeBlockContent>
                </CodeBlock>
              </TabsContent>
              <TabsContent value="log">
                <CodeBlock size="sm">
                  <CodeBlockContent>
                    <CodeBlockLine>{attr.evidenceLog}</CodeBlockLine>
                  </CodeBlockContent>
                </CodeBlock>
              </TabsContent>
              <TabsContent value="trace">
                <Trace className="pt-2">
                  <TraceLine status="error">
                    <TraceTitle>{attr.evidenceTrace}</TraceTitle>
                    <TraceDescription>{attr.commitSha}</TraceDescription>
                  </TraceLine>
                </Trace>
              </TabsContent>
              <TabsContent value="query">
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
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </TourTarget>
    </div>
  )
}

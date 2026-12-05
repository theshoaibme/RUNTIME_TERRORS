import { useState } from "react"
import { useLanguage } from "@/i18n/context"
import { SCENARIO_LABELS, STATUS_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectGroup,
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
import { KpiSparklineGrid } from "@/components/ops/KpiSparklineGrid"
import { DailyMultiLineOverviewCard } from "@/components/ops/DailyMultiLineOverviewCard"
import { RadialServiceRingsCard } from "@/components/ops/RadialCharts"
import { TourTarget } from "@/components/ui/tour"
import { IncidentDataGrid } from "@/components/ops/IncidentDataGrid"
import { ExclusionsBreakdown } from "@/components/ops/ExclusionsBreakdown"
import { SafetyGatesTimeline } from "@/components/ops/SafetyAndRecoveryTimelines"

export function OverviewPage() {
  const { t } = useLanguage()
  const {
    activeScenario,
    services,
    scenarios,
    role,
    degradedMode,
    strictLiveMode,
    agentBusy,
    setActiveNav,
    replayScenario,
    emulateCustomIncident,
    approveAction,
  } = useOps()

  const [selectedCode, setSelectedCode] = useState(activeScenario.code || "A")
  const [emulateOpen, setEmulateOpen] = useState(false)
  const [emuServiceId, setEmuServiceId] = useState(services[0]?.id ?? "edge-gateway")
  const [emuErrorRate, setEmuErrorRate] = useState("12")
  const [emuLatency, setEmuLatency] = useState("850")
  const [emuChangeObject, setEmuChangeObject] = useState("edge-gateway")
  const [emuChangeField, setEmuChangeField] = useState("spec.replicas")
  const [emuSummary, setEmuSummary] = useState("")
  const scenarioCodes = Object.keys(SCENARIO_LABELS)

  const pendingApprovalAction = activeScenario.plan.find(
    (a) => a.requiresApproval && a.status === "pending"
  )
  const gitOpsGate = activeScenario.safetyGates.find((g) => g.id === "g3")

  return (
    <div className="flex flex-col gap-4">
      {/* Active Scenario Header + 18-Scenario Replay Control */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Badge variant={activeScenario.severity === "SEV-1" ? "destructive" : "secondary"}>
              {activeScenario.severity}
            </Badge>
            <Badge variant="outline">{t(STATUS_LABELS[activeScenario.status])}</Badge>
            {strictLiveMode && scenarios.length === 0 && (
              <Badge variant="secondary">{t(UI_TEXT.strictLiveEmptyBadge)}</Badge>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{t(activeScenario.title)}</h1>
        </div>

        <TourTarget tourId="scenario-replay" className="flex flex-wrap items-center gap-2">
          {!strictLiveMode && (
            <>
              <Select value={selectedCode} onValueChange={(v) => v && setSelectedCode(v)}>
                <SelectTrigger className="w-64" aria-label={t(UI_TEXT.replayScenarioLabel)}>
                  <SelectValue>{t(SCENARIO_LABELS[selectedCode] ?? SCENARIO_LABELS.A)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {scenarioCodes.map((code) => (
                      <SelectItem key={code} value={code}>
                        {t(SCENARIO_LABELS[code])}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <Button
                size="sm"
                disabled={degradedMode}
                onClick={() => void replayScenario(selectedCode)}
              >
                {t(UI_TEXT.replayButton)}
              </Button>
            </>
          )}

          <Dialog open={emulateOpen} onOpenChange={setEmulateOpen}>
            <DialogTrigger
              render={
                <Button size="sm" variant="outline" disabled={degradedMode || agentBusy}>
                  {t(UI_TEXT.emulateIncidentButton)}
                </Button>
              }
            />
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t(UI_TEXT.emulateDialogTitle)}</DialogTitle>
              </DialogHeader>
              <div className="grid gap-3 py-2">
                <div className="grid gap-1.5">
                  <Label>{t(UI_TEXT.emulateServiceLabel)}</Label>
                  <Select
                    value={emuServiceId}
                    onValueChange={(v) => {
                      if (v) {
                        setEmuServiceId(v)
                        setEmuChangeObject(v)
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue>{emuServiceId}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {services.map((svc) => (
                          <SelectItem key={svc.id} value={svc.id}>
                            {svc.id}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label>{t(UI_TEXT.emulateErrorRateLabel)}</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={emuErrorRate}
                      onChange={(e) => setEmuErrorRate(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>{t(UI_TEXT.emulateLatencyLabel)}</Label>
                    <Input
                      type="number"
                      min={1}
                      step="10"
                      value={emuLatency}
                      onChange={(e) => setEmuLatency(e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label>{t(UI_TEXT.emulateChangeObjectLabel)}</Label>
                    <Input
                      value={emuChangeObject}
                      onChange={(e) => setEmuChangeObject(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>{t(UI_TEXT.emulateChangeFieldLabel)}</Label>
                    <Input
                      value={emuChangeField}
                      onChange={(e) => setEmuChangeField(e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label>{t(UI_TEXT.emulateSummaryLabel)}</Label>
                  <Input
                    value={emuSummary}
                    onChange={(e) => setEmuSummary(e.target.value)}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  size="sm"
                  disabled={agentBusy}
                  onClick={async () => {
                    const ok = await emulateCustomIncident({
                      serviceId: emuServiceId,
                      errorRatePct: Number(emuErrorRate) || 5,
                      latencyP99Ms: Number(emuLatency) || 500,
                      changeObject: emuChangeObject.trim() || emuServiceId,
                      changeField: emuChangeField.trim() || "spec.replicas",
                      summary: emuSummary.trim() || undefined,
                    })
                    if (ok) {
                      setEmulateOpen(false)
                      setEmuSummary("")
                    }
                  }}
                >
                  {agentBusy ? t(UI_TEXT.emulateRunningButton) : t(UI_TEXT.emulateSubmitButton)}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </TourTarget>
      </div>

      {/* Live KPI Stats Grid (shown for all 4 roles) */}
      <TourTarget tourId="kpi-grid">
        <KpiSparklineGrid />
      </TourTarget>

      {/* ReUI Radial Service SLO Rings */}
      <RadialServiceRingsCard services={services} />

      {/* Full-Width Daily Multi-Line Overview Chart */}
      <DailyMultiLineOverviewCard />

      {/* Role 1: SRE On-Call — War-room Quick Actions + Incident Grid */}
      {role === "sre" && (
        <TourTarget tourId="incident-grid">
          <IncidentDataGrid />
        </TourTarget>
      )}

      {/* Role 2: Platform Engineer — Config Diff + GitOps Safety Gates + Exclusions */}
      {role === "platform" && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t(UI_TEXT.platformPanelTitle)}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3 text-sm">
              <Badge variant="outline">{activeScenario.attribution.commitSha}</Badge>
              {gitOpsGate && (
                <Badge variant={gitOpsGate.passed ? "secondary" : "destructive"}>
                  {t(gitOpsGate.reason)}
                </Badge>
              )}
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setActiveNav("attribution")}>
                {t(UI_TEXT.navAttribution)}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActiveNav("agent")}>
                {t(UI_TEXT.adaptersTitle)}
              </Button>
            </CardFooter>
          </Card>
          <SafetyGatesTimeline gates={activeScenario.safetyGates} />
          <ExclusionsBreakdown />
        </>
      )}

      {/* Role 3: Service Owner — Owned Service Cause Review + Incident Grid */}
      {role === "owner" && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t(UI_TEXT.ownerPanelTitle)}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <p className="text-muted-foreground">{t(activeScenario.attribution.plainReason)}</p>
              <div className="flex flex-wrap gap-2">
                {activeScenario.affectedRoutes.map((r) => (
                  <Badge key={r} variant="secondary">
                    {r}
                  </Badge>
                ))}
              </div>
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setActiveNav("attribution")}>
                {t(UI_TEXT.correctCauseBtn)}
              </Button>
              {pendingApprovalAction && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={degradedMode}
                  onClick={() => approveAction(pendingApprovalAction.id)}
                >
                  {t(UI_TEXT.approveBtn)}
                </Button>
              )}
            </CardFooter>
          </Card>
          <TourTarget tourId="incident-grid">
            <IncidentDataGrid />
          </TourTarget>
        </>
      )}

      {/* Role 4: Engineering Manager — Executive Error Budget & Service Health Table */}
      {role === "manager" && (
        <>
          <TourTarget tourId="manager-budgets">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t(UI_TEXT.serviceBudgetsTitle)}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table containerClassName="max-h-64">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t(UI_TEXT.tableService)}</TableHead>
                    <TableHead>{t(UI_TEXT.tableSuccess)}</TableHead>
                    <TableHead>{t(UI_TEXT.tableBurn)}</TableHead>
                    <TableHead>{t(UI_TEXT.tableBudgetLeft)}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {services.map((svc) => (
                    <TableRow key={svc.id}>
                      <TableCell className="font-medium">{svc.name}</TableCell>
                      <TableCell className="tabular-nums">{svc.currentSli}%</TableCell>
                      <TableCell>
                        <Badge
                          variant={svc.burnRate >= 14 ? "destructive" : "secondary"}
                          className={svc.burnRate >= 14 ? undefined : STAT_TONE.healthy}
                        >
                          {svc.burnRate}×
                        </Badge>
                      </TableCell>
                      <TableCell className="w-44">
                        <div className="flex items-center gap-2">
                          <Progress value={svc.budgetRemainingPct} />
                          <span className="text-xs tabular-nums">{svc.budgetRemainingPct}%</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setActiveNav("alerts")}>
                {t(UI_TEXT.navAlerts)}
              </Button>
            </CardFooter>
          </Card>
          </TourTarget>
        </>
      )}
    </div>
  )
}

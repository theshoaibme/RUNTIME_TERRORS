import { useState } from "react"
import { useLanguage } from "@/i18n/context"
import { SCENARIO_LABELS, STATUS_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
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
import { TourTarget } from "@/components/ui/tour"
import { IncidentDataGrid } from "@/components/ops/IncidentDataGrid"
import { ExclusionsBreakdown } from "@/components/ops/ExclusionsBreakdown"
import { SafetyGatesTimeline } from "@/components/ops/SafetyAndRecoveryTimelines"

export function OverviewPage() {
  const { t } = useLanguage()
  const {
    activeScenario,
    services,
    role,
    degradedMode,
    setActiveNav,
    replayScenario,
    approveAction,
  } = useOps()

  const [selectedCode, setSelectedCode] = useState(activeScenario.code || "A")
  const scenarioCodes = Object.keys(SCENARIO_LABELS)

  const pendingApprovalAction = activeScenario.plan.find(
    (a) => a.requiresApproval && a.status === "pending"
  )
  const gitOpsGate = activeScenario.safetyGates.find((g) => g.id === "g3")

  return (
    <div className="flex flex-col gap-6">
      {/* Active Scenario Header + 18-Scenario Replay Control */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Badge variant={activeScenario.severity === "SEV-1" ? "destructive" : "secondary"}>
              {activeScenario.severity}
            </Badge>
            <Badge variant="outline">{t(STATUS_LABELS[activeScenario.status])}</Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{t(activeScenario.title)}</h1>
          {t(activeScenario.plainSummary) !== t(activeScenario.title) && (
            <p className="text-sm text-muted-foreground">{t(activeScenario.plainSummary)}</p>
          )}
        </div>

        <TourTarget tourId="scenario-replay" className="flex flex-wrap items-center gap-2">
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
        </TourTarget>
      </div>

      {/* Live KPI Stats Grid (shown for all 4 roles) */}
      <TourTarget tourId="kpi-grid">
        <KpiSparklineGrid />
      </TourTarget>

      {/* Role 0: Super Admin — Full System Control + Gates + Exclusions + Incident Grid */}
      {role === "super_admin" && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t(UI_TEXT.superAdminPanelTitle)}</CardTitle>
              <CardDescription>
                {activeScenario.attribution.objectKind}/{activeScenario.attribution.objectName} •{" "}
                {activeScenario.attribution.field}: {activeScenario.attribution.previousValue} →{" "}
                {activeScenario.attribution.currentValue}
              </CardDescription>
            </CardHeader>
            <CardFooter className="flex flex-wrap gap-2">
              {pendingApprovalAction && (
                <Button
                  size="sm"
                  disabled={degradedMode}
                  onClick={() => approveAction(pendingApprovalAction.id)}
                >
                  {t(UI_TEXT.approveBtn)}
                </Button>
              )}
              <Button
                size="sm"
                variant="secondary"
                disabled={degradedMode || activeScenario.verifiedRecovered}
                onClick={verifyRecovery}
              >
                {t(UI_TEXT.verifyBtn)}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActiveNav("sli")}>
                {t(UI_TEXT.navSli)}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActiveNav("attribution")}>
                {t(UI_TEXT.navAttribution)}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActiveNav("recovery")}>
                {t(UI_TEXT.navRecovery)}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActiveNav("agent")}>
                {t(UI_TEXT.navAgent)}
              </Button>
            </CardFooter>
          </Card>
          <SafetyGatesTimeline gates={activeScenario.safetyGates} />
          <ExclusionsBreakdown />
          <TourTarget tourId="incident-grid">
            <IncidentDataGrid />
          </TourTarget>
        </>
      )}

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
              <CardDescription>
                {activeScenario.attribution.objectKind}/{activeScenario.attribution.objectName} •{" "}
                {activeScenario.attribution.field}: {activeScenario.attribution.previousValue} →{" "}
                {activeScenario.attribution.currentValue}
              </CardDescription>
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
              <CardDescription>{activeScenario.service}</CardDescription>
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
              <CardDescription>
                -{activeScenario.budgetConsumedPct}% / {activeScenario.budgetRemainingPct}%
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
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

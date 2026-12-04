import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  GitBranchIcon,
  PieChartIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  UserCheckIcon,
  WrenchIcon,
} from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { STATUS_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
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
import { Separator } from "@/components/ui/separator"

export function OverviewPage() {
  const { t, lang } = useLanguage()
  const {
    activeScenario,
    scenarios,
    services,
    role,
    setActiveScenarioId,
    setActiveNav,
    computedSli,
    approveAction,
    verifyRecovery,
  } = useOps()

  const pendingApprovalAction = activeScenario.plan.find(
    (a) => a.requiresApproval && a.status === "pending"
  )
  const gitOpsGate = activeScenario.safetyGates.find((g) => g.id === "g3")

  return (
    <div className="flex flex-col gap-6">
      {/* Active Scenario Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Badge variant={activeScenario.severity === "SEV-1" ? "destructive" : "secondary"}>
              {activeScenario.severity}
            </Badge>
            <Badge variant="outline">{t(STATUS_LABELS[activeScenario.status])}</Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{t(activeScenario.title)}</h1>
          <p className="text-sm text-muted-foreground">{t(activeScenario.plainSummary)}</p>
        </div>
      </div>

      {/* Role-Specific Control Panel */}
      {role === "sre" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheckIcon />
              <span>
                {lang === "bn" ? "এসআরই কন্ট্রোল প্যানেল" : "SRE On-Call Control Panel"}
              </span>
            </CardTitle>
            <CardDescription>
              {lang === "bn"
                ? "দ্রুত অনুমোদন দিন, সমাধান চালান বা সুস্থতা যাচাই করুন।"
                : "Approve pending fixes, run recovery, or verify health."}
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex flex-wrap gap-2">
            {pendingApprovalAction && (
              <Button size="sm" onClick={() => approveAction(pendingApprovalAction.id)}>
                <CheckCircle2Icon data-icon="inline-start" />
                {t(UI_TEXT.approveBtn)}
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              disabled={activeScenario.verifiedRecovered}
              onClick={verifyRecovery}
            >
              <ShieldCheckIcon data-icon="inline-start" />
              {t(UI_TEXT.verifyBtn)}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setActiveNav("recovery")}>
              {t(UI_TEXT.navRecovery)}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
            <Button size="sm" variant="outline" onClick={() => setActiveNav("agent")}>
              {t(UI_TEXT.navAgent)}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {role === "platform" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <GitBranchIcon />
              <span>
                {lang === "bn"
                  ? "প্ল্যাটফর্ম ও গিট-অপস প্যানেল"
                  : "Platform & GitOps Control Panel"}
              </span>
            </CardTitle>
            <CardDescription>
              {activeScenario.attribution.objectKind}/{activeScenario.attribution.objectName} •{" "}
              {activeScenario.attribution.field}: {activeScenario.attribution.previousValue} →{" "}
              {activeScenario.attribution.currentValue}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3 text-sm">
            <Badge variant="outline">Commit: {activeScenario.attribution.commitSha}</Badge>
            {gitOpsGate && (
              <Badge variant={gitOpsGate.passed ? "secondary" : "destructive"}>
                {t(gitOpsGate.reason)}
              </Badge>
            )}
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setActiveNav("attribution")}>
              {t(UI_TEXT.navAttribution)}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
            <Button size="sm" variant="outline" onClick={() => setActiveNav("recovery")}>
              {t(UI_TEXT.safetyGatesTitle)}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {role === "owner" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserCheckIcon />
              <span>
                {lang === "bn"
                  ? "সার্ভিস মালিক পর্যালোচনা প্যানেল"
                  : "Service Owner Review Panel"}
              </span>
            </CardTitle>
            <CardDescription>
              {lang === "bn"
                ? `দায়ী সার্ভিস: ${activeScenario.service} — প্রমাণ দেখে গ্রহণ বা সংশোধন করুন।`
                : `Affected service: ${activeScenario.service} — review evidence or correct the cause.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {t(activeScenario.attribution.plainReason)}
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setActiveNav("attribution")}>
              {t(UI_TEXT.correctCauseBtn)}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
            {pendingApprovalAction && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => approveAction(pendingApprovalAction.id)}
              >
                <CheckCircle2Icon data-icon="inline-start" />
                {t(UI_TEXT.approveBtn)}
              </Button>
            )}
          </CardFooter>
        </Card>
      )}

      {role === "manager" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PieChartIcon />
              <span>
                {lang === "bn"
                  ? "ম্যানেজার বাজেট ড্যাশবোর্ড"
                  : "Manager Budget Dashboard"}
              </span>
            </CardTitle>
            <CardDescription>
              {lang === "bn"
                ? `এই ঘটনায় খরচ হয়েছে: ${activeScenario.budgetConsumedPct}% | বাকি আছে: ${activeScenario.budgetRemainingPct}%`
                : `Consumed by this case: ${activeScenario.budgetConsumedPct}% | Remaining: ${activeScenario.budgetRemainingPct}%`}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            {services.slice(0, 3).map((svc) => (
              <div key={svc.id} className="flex flex-col gap-1.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{svc.name}</span>
                  <span className="text-xs text-muted-foreground">{svc.budgetRemainingPct}%</span>
                </div>
                <Progress value={svc.budgetRemainingPct} />
              </div>
            ))}
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setActiveNav("sli")}>
              {t(UI_TEXT.navSli)}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
            <Button size="sm" variant="outline" onClick={() => setActiveNav("alerts")}>
              {t(UI_TEXT.navAlerts)}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* 3 Simple Questions */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>{t(UI_TEXT.q1Title)}</CardDescription>
            <CardTitle className="flex items-center gap-2 text-lg">
              {computedSli.isBurningAboveTarget && !activeScenario.verifiedRecovered ? (
                <>
                  <AlertTriangleIcon className="text-destructive" />
                  <span>{t(UI_TEXT.q1Yes)}</span>
                </>
              ) : (
                <>
                  <ShieldCheckIcon className="text-primary" />
                  <span>{t(UI_TEXT.q1No)}</span>
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {t(UI_TEXT.userVisibleErrorRate)}: <strong>{computedSli.userVisibleErrorRatePct}%</strong>
            </p>
          </CardContent>
          <CardFooter>
            <Button variant="outline" size="sm" onClick={() => setActiveNav("sli")}>
              {t(UI_TEXT.navSli)}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>{t(UI_TEXT.q2Title)}</CardDescription>
            <CardTitle className="flex items-center gap-2 text-lg">
              <WrenchIcon />
              <span>{activeScenario.attribution.objectName}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">{activeScenario.attribution.field}:</span>
              <Badge variant="outline">{activeScenario.attribution.previousValue}</Badge>
              <span>→</span>
              <Badge variant="destructive">{activeScenario.attribution.currentValue}</Badge>
            </div>
          </CardContent>
          <CardFooter>
            <Button variant="outline" size="sm" onClick={() => setActiveNav("attribution")}>
              {t(UI_TEXT.navAttribution)}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>{t(UI_TEXT.q3Title)}</CardDescription>
            <CardTitle className="flex items-center gap-2 text-lg">
              {activeScenario.isAutoFixSafe ? (
                <>
                  <ShieldCheckIcon className="text-primary" />
                  <span>{t(UI_TEXT.q3Auto)}</span>
                </>
              ) : (
                <>
                  <ShieldAlertIcon className="text-destructive" />
                  <span>{t(UI_TEXT.q3Human)}</span>
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {t(UI_TEXT.budgetRemainingLabel)}: <strong>{activeScenario.budgetRemainingPct}%</strong>
            </p>
          </CardContent>
          <CardFooter>
            <Button variant="outline" size="sm" onClick={() => setActiveNav("recovery")}>
              {t(UI_TEXT.navRecovery)}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardFooter>
        </Card>
      </div>

      <Separator />

      {/* Clean Scenario Switcher */}
      <div className="flex flex-col gap-3">
        <h2 className="text-base font-medium">{t(UI_TEXT.scenarioLabel)}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {scenarios.map((sc) => {
            const isActive = sc.id === activeScenario.id
            return (
              <Card key={sc.id} className={isActive ? "border-primary" : undefined}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Badge variant={isActive ? "default" : "outline"}>
                      {lang === "bn" ? `কেস ${sc.code}` : `Case ${sc.code}`}
                    </Badge>
                    <Badge variant={sc.severity === "SEV-1" ? "destructive" : "secondary"}>
                      {sc.severity}
                    </Badge>
                  </div>
                  <CardTitle className="text-sm">{t(sc.title)}</CardTitle>
                  <CardDescription className="text-xs">{t(sc.plainSummary)}</CardDescription>
                </CardHeader>
                <CardFooter>
                  <Button
                    variant={isActive ? "default" : "outline"}
                    size="sm"
                    className="w-full"
                    onClick={() => setActiveScenarioId(sc.id)}
                  >
                    {isActive
                      ? lang === "bn"
                        ? "চালু আছে"
                        : "Active"
                      : lang === "bn"
                        ? "দেখুন"
                        : "View"}
                  </Button>
                </CardFooter>
              </Card>
            )
          })}
        </div>
      </div>
    </div>
  )
}

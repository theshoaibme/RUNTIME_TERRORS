import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  WrenchIcon,
} from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { ROLE_LABELS, STATUS_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
    setActiveScenarioId,
    setActiveNav,
    computedSli,
    role,
  } = useOps()

  const roleInfo = ROLE_LABELS[role]

  return (
    <div className="flex flex-col gap-6">
      {/* Role guidance alert */}
      <Alert>
        <CheckCircle2Icon />
        <AlertTitle>
          {t(UI_TEXT.roleLabel)}: {t(roleInfo.label)}
        </AlertTitle>
        <AlertDescription>{t(roleInfo.desc)}</AlertDescription>
      </Alert>

      {/* Active Incident Summary Banner */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant={activeScenario.severity === "SEV-1" ? "destructive" : "secondary"}>
                {activeScenario.severity}
              </Badge>
              <Badge variant="outline">{t(STATUS_LABELS[activeScenario.status])}</Badge>
            </div>
            <Badge variant="secondary">{activeScenario.service}</Badge>
          </div>
          <CardTitle className="text-xl">{t(activeScenario.title)}</CardTitle>
          <CardDescription>{t(activeScenario.plainSummary)}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            {/* Question 1 */}
            <Card>
              <CardHeader>
                <CardDescription>{t(UI_TEXT.q1Title)}</CardDescription>
                <CardTitle className="flex items-center gap-2 text-base">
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
              <CardContent className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t(UI_TEXT.userVisibleErrorRate)}</span>
                  <Badge variant={computedSli.userVisibleErrorRatePct > 1 ? "destructive" : "secondary"}>
                    {computedSli.userVisibleErrorRatePct}%
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t(UI_TEXT.burnRateLabel)}</span>
                  <Badge variant="outline">{computedSli.burnRate}×</Badge>
                </div>
              </CardContent>
              <CardFooter>
                <Button variant="outline" size="sm" onClick={() => setActiveNav("sli")}>
                  {t(UI_TEXT.navSli)}
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </CardFooter>
            </Card>

            {/* Question 2 */}
            <Card>
              <CardHeader>
                <CardDescription>{t(UI_TEXT.q2Title)}</CardDescription>
                <CardTitle className="flex items-center gap-2 text-base">
                  <WrenchIcon />
                  <span className="truncate">{activeScenario.attribution.objectName}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <div className="text-muted-foreground truncate">
                  {activeScenario.attribution.objectKind} / {activeScenario.attribution.field}
                </div>
                <div className="flex items-center gap-2">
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

            {/* Question 3 */}
            <Card>
              <CardHeader>
                <CardDescription>{t(UI_TEXT.q3Title)}</CardDescription>
                <CardTitle className="flex items-center gap-2 text-base">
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
              <CardContent className="flex flex-col gap-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t(UI_TEXT.budgetRemainingLabel)}</span>
                  <span>{activeScenario.budgetRemainingPct}%</span>
                </div>
                <Progress value={activeScenario.budgetRemainingPct} />
              </CardContent>
              <CardFooter>
                <Button variant="outline" size="sm" onClick={() => setActiveNav("recovery")}>
                  {t(UI_TEXT.navRecovery)}
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </CardFooter>
            </Card>
          </div>
        </CardContent>
      </Card>

      <Separator />

      {/* Scenario Switcher */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t(UI_TEXT.scenarioLabel)}</h2>
          <span className="text-sm text-muted-foreground">
            {lang === "bn"
              ? "বিভিন্ন বাস্তব পরিস্থিতি পরীক্ষা করতে নিচের যেকোনো কার্ডে ক্লিক করুন"
              : "Click any card below to test different incident scenarios"}
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {scenarios.map((sc) => {
            const isActive = sc.id === activeScenario.id
            return (
              <Card key={sc.id} className={isActive ? "border-primary" : undefined}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={isActive ? "default" : "outline"}>
                      {lang === "bn" ? `কেস ${sc.code}` : `Case ${sc.code}`}
                    </Badge>
                    <Badge variant={sc.severity === "SEV-1" ? "destructive" : "secondary"}>
                      {sc.severity}
                    </Badge>
                  </div>
                  <CardTitle className="text-sm">{t(sc.title)}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">{t(sc.plainSummary)}</p>
                </CardContent>
                <CardFooter>
                  <Button
                    variant={isActive ? "default" : "outline"}
                    size="sm"
                    className="w-full"
                    onClick={() => setActiveScenarioId(sc.id)}
                  >
                    {isActive
                      ? lang === "bn"
                        ? "বর্তমানে সক্রিয়"
                        : "Active Now"
                      : lang === "bn"
                        ? "এই ঘটনা দেখুন"
                        : "Inspect Case"}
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

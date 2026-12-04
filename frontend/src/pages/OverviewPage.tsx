import {
  AlertTriangleIcon,
  ArrowRightIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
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
import { Separator } from "@/components/ui/separator"

export function OverviewPage() {
  const { t, lang } = useLanguage()
  const {
    activeScenario,
    scenarios,
    setActiveScenarioId,
    setActiveNav,
    computedSli,
  } = useOps()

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

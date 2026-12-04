import { useState } from "react"
import { ShieldAlertIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import type { AutonomyLevel, ReasoningAdapter, TelemetryAdapter } from "@/types/ops"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { TrajectoryViewer } from "@/components/ops/TrajectoryViewer"
import { TourTarget } from "@/components/ui/tour"

const LEVELS: AutonomyLevel[] = ["L0", "L1", "L2", "L3"]

export function AgentControlPage() {
  const { t } = useLanguage()
  const [killOpen, setKillOpen] = useState(false)
  const {
    activeScenario,
    autonomy,
    degradedMode,
    setAutonomy,
    triggerKillSwitch,
    takeOverAgent,
    runAgentOnActive,
    reasoningAdapter,
    telemetryAdapter,
    setAdapters,
    answerClarification,
  } = useOps()

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.agentTitle)}</h1>

        <TourTarget tourId="agent-killswitch" className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={degradedMode}
            onClick={() => void runAgentOnActive()}
          >
            {t(UI_TEXT.runAgentLabel)}
          </Button>
          <Button variant="outline" size="sm" disabled={degradedMode} onClick={takeOverAgent}>
            {t(UI_TEXT.takeOverLabel)}
          </Button>
          <AlertDialog open={killOpen} onOpenChange={setKillOpen}>
            <AlertDialogTrigger render={<Button variant="destructive" size="sm" disabled={degradedMode} />}>
              {t(UI_TEXT.killSwitch)}
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t(UI_TEXT.killSwitchTitle)}</AlertDialogTitle>
                <AlertDialogDescription>{t(UI_TEXT.killSwitchDesc)}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t(UI_TEXT.cancel)}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    triggerKillSwitch()
                    setKillOpen(false)
                  }}
                >
                  {t(UI_TEXT.confirmStop)}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </TourTarget>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Autonomy Selector */}
        <TourTarget tourId="agent-autonomy">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t(UI_TEXT.autonomyTitle)}</CardTitle>
          </CardHeader>
          <CardContent>
            <ToggleGroup
              value={[autonomy]}
              disabled={degradedMode}
              onValueChange={(vals) => {
                const next = vals[0] as AutonomyLevel | undefined
                if (next) setAutonomy(next)
              }}
            >
              {LEVELS.map((lvl) => (
                <ToggleGroupItem key={lvl} value={lvl}>
                  {lvl}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </CardContent>
        </Card>
        </TourTarget>

        {/* Live Adapter Switcher */}
        <TourTarget tourId="agent-adapters">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t(UI_TEXT.adaptersTitle)}</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="adp-reason">{t(UI_TEXT.reasoningLabel)}</FieldLabel>
                <Select
                  value={reasoningAdapter}
                  disabled={degradedMode}
                  onValueChange={(v) => setAdapters({ reasoningAdapter: v as ReasoningAdapter })}
                >
                  <SelectTrigger id="adp-reason">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="llm">LLM</SelectItem>
                      <SelectItem value="rules">Rules</SelectItem>
                      <SelectItem value="fault">Fault</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="adp-tel">{t(UI_TEXT.telemetryLabel)}</FieldLabel>
                <Select
                  value={telemetryAdapter}
                  disabled={degradedMode}
                  onValueChange={(v) => setAdapters({ telemetryAdapter: v as TelemetryAdapter })}
                >
                  <SelectTrigger id="adp-tel">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="fixture">Fixture</SelectItem>
                      <SelectItem value="live">Live OTel</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
        </TourTarget>
      </div>

      {/* Clarification if needed */}
      {activeScenario.clarificationQuestion && (
        <Alert variant="destructive">
          <ShieldAlertIcon />
          <AlertTitle>{t(activeScenario.clarificationQuestion)}</AlertTitle>
          <AlertDescription className="flex flex-wrap gap-2 pt-2">
            {activeScenario.clarificationOptions?.map((opt, idx) => (
              <Button
                key={idx}
                size="sm"
                disabled={degradedMode}
                variant={idx === 0 ? "default" : "outline"}
                onClick={() => answerClarification(idx)}
              >
                {t(opt)}
              </Button>
            ))}
          </AlertDescription>
        </Alert>
      )}

      {/* Interactive Step-by-Step Trajectory Viewer */}
      <TourTarget tourId="agent-trajectory">
        <TrajectoryViewer steps={activeScenario.trajectory} />
      </TourTarget>
    </div>
  )
}

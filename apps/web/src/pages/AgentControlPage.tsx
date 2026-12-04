import { HandIcon, OctagonAlertIcon, ShieldAlertIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import type { AutonomyLevel, ReasoningAdapter, TelemetryAdapter } from "@/types/ops"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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

const LEVELS: AutonomyLevel[] = ["L0", "L1", "L2", "L3"]

export function AgentControlPage() {
  const { t, lang } = useLanguage()
  const {
    activeScenario,
    autonomy,
    setAutonomy,
    triggerKillSwitch,
    takeOverAgent,
    reasoningAdapter,
    telemetryAdapter,
    setAdapters,
    answerClarification,
  } = useOps()

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.agentTitle)}</h1>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={takeOverAgent}>
            <HandIcon data-icon="inline-start" />
            {lang === "bn" ? "দায়িত্ব নিন" : "Take Over"}
          </Button>
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="destructive" size="sm" />}>
              <OctagonAlertIcon data-icon="inline-start" />
              {t(UI_TEXT.killSwitch)}
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t(UI_TEXT.killSwitchTitle)}</AlertDialogTitle>
                <AlertDialogDescription>{t(UI_TEXT.killSwitchDesc)}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t(UI_TEXT.cancel)}</AlertDialogCancel>
                <AlertDialogAction onClick={triggerKillSwitch}>
                  {t(UI_TEXT.confirmStop)}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Autonomy Selector */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t(UI_TEXT.autonomyTitle)}</CardTitle>
          </CardHeader>
          <CardContent>
            <ToggleGroup
              value={[autonomy]}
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

        {/* Live Adapter Switcher */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {lang === "bn" ? "অ্যাডাপ্টার পরিবর্তন" : "Runtime Adapters"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="adp-reason">
                  {lang === "bn" ? "এআই মডেল" : "Reasoning"}
                </FieldLabel>
                <Select
                  value={reasoningAdapter}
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
                <FieldLabel htmlFor="adp-tel">
                  {lang === "bn" ? "টেলিমেট্রি" : "Telemetry"}
                </FieldLabel>
                <Select
                  value={telemetryAdapter}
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
                variant={idx === 0 ? "default" : "outline"}
                onClick={() => answerClarification(idx)}
              >
                {t(opt)}
              </Button>
            ))}
          </AlertDescription>
        </Alert>
      )}

      {/* Simple Step Log */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.trajectoryTitle)}</CardTitle>
        </CardHeader>
        <CardContent>
          <Accordion multiple defaultValue={["step-1"]}>
            {activeScenario.trajectory.map((step) => (
              <AccordionItem key={step.step} value={`step-${step.step}`}>
                <AccordionTrigger>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">
                      {lang === "bn" ? `ধাপ ${step.step}` : `Step ${step.step}`}
                    </Badge>
                    <span className="text-sm">{t(step.summary)}</span>
                    <Badge
                      variant={
                        step.guardrailStatus === "blocked"
                          ? "destructive"
                          : step.guardrailStatus === "warn"
                            ? "secondary"
                            : "default"
                      }
                    >
                      {t(step.guardrail)}
                    </Badge>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="flex gap-4 text-xs text-muted-foreground">
                    <span>{step.tool}</span>
                    <span>{step.durationMs} ms</span>
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </CardContent>
      </Card>
    </div>
  )
}

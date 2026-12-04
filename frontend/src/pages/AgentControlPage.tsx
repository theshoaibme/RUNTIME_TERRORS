import { BotIcon, CheckCircle2Icon, OctagonAlertIcon, ShieldAlertIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { AUTONOMY_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import type { AutonomyLevel } from "@/types/ops"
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
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

const LEVELS: AutonomyLevel[] = ["L0", "L1", "L2", "L3"]

export function AgentControlPage() {
  const { t, lang } = useLanguage()
  const { activeScenario, autonomy, setAutonomy, triggerKillSwitch, answerClarification } = useOps()

  return (
    <div className="flex flex-col gap-6">
      {/* Autonomy Level + Kill Switch */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <BotIcon />
              <CardTitle>{t(UI_TEXT.agentTitle)}</CardTitle>
            </div>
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
          <CardDescription>{t(UI_TEXT.agentSub)}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t(UI_TEXT.autonomyTitle)}</span>
            <ToggleGroup
              value={[autonomy]}
              onValueChange={(vals) => {
                const next = vals[0] as AutonomyLevel | undefined
                if (next) setAutonomy(next)
              }}
            >
              {LEVELS.map((lvl) => (
                <ToggleGroupItem key={lvl} value={lvl}>
                  {t(AUTONOMY_LABELS[lvl].short)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <Alert>
            <CheckCircle2Icon />
            <AlertTitle>{t(AUTONOMY_LABELS[autonomy].short)}</AlertTitle>
            <AlertDescription>{t(AUTONOMY_LABELS[autonomy].plain)}</AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      {/* Clarification Prompt if NEEDS_REVIEW */}
      {activeScenario.clarificationQuestion && (
        <Alert variant="destructive">
          <ShieldAlertIcon />
          <AlertTitle>
            {lang === "bn"
              ? "এআই নিশ্চিত নয় — আপনার একটি উত্তর প্রয়োজন"
              : "AI Needs One Human Decision"}
          </AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <span>{t(activeScenario.clarificationQuestion)}</span>
            <div className="flex flex-wrap gap-2">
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
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Trajectory Viewer */}
      <Card>
        <CardHeader>
          <CardTitle>{t(UI_TEXT.trajectoryTitle)}</CardTitle>
          <CardDescription>
            {lang === "bn"
              ? "এআই এজেন্ট প্রতিটি ধাপে কী টুল চালিয়েছে এবং নিরাপত্তা স্তর কী বলেছে তার পূর্ণ বিবরণ।"
              : "Full step-by-step replay of tool calls, summaries, and guardrail decisions."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Accordion multiple defaultValue={["step-1"]}>
            {activeScenario.trajectory.map((step) => (
              <AccordionItem key={step.step} value={`step-${step.step}`}>
                <AccordionTrigger>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">
                      {lang === "bn" ? `ধাপ ${step.step}` : `Step ${step.step}`}
                    </Badge>
                    <span className="font-mono text-sm">{step.tool}</span>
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
                  <div className="flex flex-col gap-2 text-sm">
                    <p>{t(step.summary)}</p>
                    <div className="flex gap-4 text-xs text-muted-foreground">
                      <span>{step.durationMs} ms</span>
                      <span>{step.tokens} tokens</span>
                    </div>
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

import { useLanguage } from "@/i18n/context"
import { STAT_TONE } from "@/lib/status-styles"
import { UI_TEXT } from "@/i18n/translations"
import type { AgentTrajectoryStep } from "@/types/ops"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export function TrajectoryViewer({ steps }: { steps: AgentTrajectoryStep[] }) {
  const { t } = useLanguage()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t(UI_TEXT.trajectoryTitle)}</CardTitle>
      </CardHeader>
      <CardContent>
        {steps.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t(UI_TEXT.trajectoryEmptyHint)}</p>
        ) : (
        <Accordion multiple defaultValue={["step-1"]}>
          {steps.map((step) => (
            <AccordionItem key={step.step} value={`step-${step.step}`}>
              <AccordionTrigger>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">
                    {t(UI_TEXT.ladderStepLabel)} {step.step}
                  </Badge>
                  <span className="font-mono text-xs">{step.tool}</span>
                  <span className="text-sm">
                    {step.guardrailStatus === "blocked"
                      ? t(UI_TEXT.guardrailBlockedSummary)
                      : t(step.summary)}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(step.guardrailVerdicts ?? [
                      { layer: step.guardrailCategory, allowed: step.guardrailStatus === "pass" },
                    ]).map((gv, i) => (
                      <Badge
                        key={i}
                        variant={gv.allowed ? "secondary" : "destructive"}
                        className={gv.allowed ? STAT_TONE.healthy : undefined}
                      >
                        {gv.layer}
                      </Badge>
                    ))}
                  </div>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <span className="text-muted-foreground">{t(UI_TEXT.argumentsLabel)}:</span>
                    <code className="font-mono">{step.arguments}</code>
                  </div>
                  <div className="flex flex-wrap gap-4 text-muted-foreground tabular-nums">
                    <span>
                      {t(UI_TEXT.guardrailLabel)}: {step.guardrailCategory}
                    </span>
                    <span>
                      {t(UI_TEXT.durationLabel)}: {step.durationMs} ms
                    </span>
                    <span>
                      {t(UI_TEXT.tokensLabel)}: {step.tokens}
                    </span>
                  </div>
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        )}
      </CardContent>
    </Card>
  )
}

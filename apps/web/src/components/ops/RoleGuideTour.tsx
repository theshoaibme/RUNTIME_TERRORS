import { CheckCircle2Icon, CircleIcon, CompassIcon, RotateCcwIcon, XIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import {
  ROLE_GUIDE_STEPS,
  ROLE_LABELS,
  UI_TEXT,
  type RoleGuideStep,
} from "@/i18n/translations"
import type { NavSection, RoleId } from "@/types/ops"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CardDescription, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  TourCard,
  TourContent,
  TourFooter,
  TourHeader,
  TourProgress,
  TourRoot,
  TourSpotlight,
} from "@/components/ui/tour"

const NAV_LABEL_KEYS: Record<NavSection, keyof typeof UI_TEXT> = {
  overview: "navOverview",
  sli: "navSli",
  attribution: "navAttribution",
  recovery: "navRecovery",
  agent: "navAgent",
  workers: "navWorkers",
  logs: "navLogs",
  observability: "navObservability",
  pir: "navPir",
  alerts: "navAlerts",
  profile: "navProfile",
}

interface HeaderGuideMenuProps {
  role: RoleId
  completedStepIds: string[]
  onStartTour: (stepIndex?: number) => void
  onRestartTour: () => void
  onNavigate: (nav: NavSection) => void
}

export function HeaderGuideMenu({
  role,
  completedStepIds,
  onStartTour,
  onRestartTour,
  onNavigate,
}: HeaderGuideMenuProps) {
  const { t } = useLanguage()
  const steps = ROLE_GUIDE_STEPS[role] ?? []
  const roleLabel = t(ROLE_LABELS[role].label)
  const completedCount = steps.filter((s) => completedStepIds.includes(s.id)).length
  const hasProgress = completedCount > 0

  // Group steps page-by-page preserving order
  const pageGroups: { nav: NavSection; items: { step: RoleGuideStep; index: number }[] }[] = []
  steps.forEach((step, index) => {
    const existing = pageGroups.find((g) => g.nav === step.nav)
    if (existing) {
      existing.items.push({ step, index })
    } else {
      pageGroups.push({ nav: step.nav, items: [{ step, index }] })
    }
  })

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
        <CompassIcon data-icon="inline-start" />
        {t(UI_TEXT.guideMenuLabel)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 overflow-hidden">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between gap-2">
            <span>{t(UI_TEXT.guideMenuTitle)}</span>
            <Badge variant="secondary">{roleLabel}</Badge>
          </DropdownMenuLabel>
          <DropdownMenuItem
            onClick={() => {
              const first = steps[0]
              if (first) onNavigate(first.nav)
              if (hasProgress) onRestartTour()
              else onStartTour(0)
            }}
          >
            {hasProgress ? (
              <RotateCcwIcon data-icon="inline-start" />
            ) : (
              <CompassIcon data-icon="inline-start" />
            )}
            <span>
              {hasProgress ? t(UI_TEXT.guideTourAgain) : t(UI_TEXT.guideStartFull)}
            </span>
            <Badge variant="outline" className="ml-auto tabular-nums">
              {completedCount}/{steps.length} {t(UI_TEXT.guideCompletedLabel)}
            </Badge>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />
        <ScrollArea className="h-80 max-h-[55vh] pr-2">
          {pageGroups.map((group, groupIdx) => (
            <div key={group.nav}>
              {groupIdx > 0 && <DropdownMenuSeparator />}
              <DropdownMenuGroup>
                <DropdownMenuLabel className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{t(UI_TEXT[NAV_LABEL_KEYS[group.nav]])}</span>
                  <span className="tabular-nums">
                    {group.items.length} {t(UI_TEXT.guideToursCountLabel)}
                  </span>
                </DropdownMenuLabel>
                {group.items.map(({ step, index }) => {
                  const isDone = completedStepIds.includes(step.id)
                  return (
                    <DropdownMenuItem
                      key={step.id}
                      onClick={() => {
                        onNavigate(step.nav)
                        onStartTour(index)
                      }}
                    >
                      {isDone ? (
                        <CheckCircle2Icon className="text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <CircleIcon className="text-muted-foreground" />
                      )}
                      <span className="truncate">{t(step.title)}</span>
                      <Badge
                        variant={isDone ? "secondary" : "outline"}
                        className="ml-auto shrink-0 text-[10px]"
                      >
                        {isDone ? t(UI_TEXT.guideCompletedLabel) : t(UI_TEXT.guidePendingLabel)}
                      </Badge>
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuGroup>
            </div>
          ))}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface RoleGuideTourDialogProps {
  open: boolean
  role: RoleId
  stepIndex: number
  onStepChange: (nextIndex: number) => void
  onMarkStepDone: (stepId: string) => void
  onSkipAll: () => void
  onClose: () => void
  onNavigate: (nav: NavSection) => void
}

export function RoleGuideTourDialog({
  open,
  role,
  stepIndex,
  onStepChange,
  onMarkStepDone,
  onSkipAll,
  onClose,
  onNavigate,
}: RoleGuideTourDialogProps) {
  const { t } = useLanguage()
  const steps = ROLE_GUIDE_STEPS[role] ?? []
  const safeIndex = Math.min(Math.max(0, stepIndex), Math.max(0, steps.length - 1))
  const currentStep = steps[safeIndex]

  if (!currentStep) return null

  const isFirst = safeIndex === 0
  const isLast = safeIndex === steps.length - 1
  const roleLabel = t(ROLE_LABELS[role].label)

  const goTo = (nextIdx: number) => {
    onMarkStepDone(currentStep.id)
    const target = steps[nextIdx]
    if (!target) return
    onNavigate(target.nav)
    onStepChange(nextIdx)
  }

  const handleFinish = () => {
    onMarkStepDone(currentStep.id)
    onSkipAll()
  }

  return (
    <TourRoot
      open={open}
      targetId={currentStep.target}
      stepIndex={safeIndex}
      totalSteps={steps.length}
      onNext={() => {
        if (!isLast) goTo(safeIndex + 1)
      }}
      onPrev={() => {
        if (!isFirst) goTo(safeIndex - 1)
      }}
      onClose={onClose}
    >
      <TourSpotlight />
      <TourCard aria-label={t(currentStep.title)}>
        <TourHeader>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{roleLabel}</Badge>
              <Badge variant="outline">
                {t(UI_TEXT[NAV_LABEL_KEYS[currentStep.nav]])}
              </Badge>
              <span className="text-xs text-muted-foreground tabular-nums">
                {t(UI_TEXT.guideStepPrefix)} {safeIndex + 1} {t(UI_TEXT.guideOfLabel)} {steps.length}
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t(UI_TEXT.cancel)}
              onClick={onClose}
            >
              <XIcon />
            </Button>
          </div>
          <CardTitle className="pt-1 text-base">{t(currentStep.title)}</CardTitle>
          <CardDescription>{t(currentStep.description)}</CardDescription>
        </TourHeader>

        <TourContent>
          <TourProgress />
        </TourContent>

        <TourFooter>
          <Button variant="ghost" size="sm" onClick={onSkipAll}>
            {t(UI_TEXT.guideSkipAll)}
          </Button>
          <div className="flex items-center gap-2">
            {!isFirst && (
              <Button variant="outline" size="sm" onClick={() => goTo(safeIndex - 1)}>
                {t(UI_TEXT.guidePrev)}
              </Button>
            )}
            {isLast ? (
              <Button size="sm" onClick={handleFinish}>
                {t(UI_TEXT.guideFinish)}
              </Button>
            ) : (
              <Button size="sm" onClick={() => goTo(safeIndex + 1)}>
                {t(UI_TEXT.guideNext)}
              </Button>
            )}
          </div>
        </TourFooter>
      </TourCard>
    </TourRoot>
  )
}

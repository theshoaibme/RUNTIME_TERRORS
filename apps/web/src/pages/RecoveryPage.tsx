import {
  CheckCircle2Icon,
  LockIcon,
  PlayIcon,
  RepeatIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  XCircleIcon,
} from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { STATUS_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export function RecoveryPage() {
  const { t, lang } = useLanguage()
  const {
    activeScenario,
    role,
    approveAction,
    executeAction,
    replayAction,
    rejectToReview,
    escalateIncident,
    verifyRecovery,
    closeIncident,
  } = useOps()

  const canApprove = role === "sre" || role === "platform" || role === "owner"
  const canExecute = role === "sre" || role === "platform"

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.recoveryTitle)}</h1>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{t(STATUS_LABELS[activeScenario.status])}</Badge>
          <Badge variant={activeScenario.verifiedRecovered ? "default" : "destructive"}>
            {activeScenario.verifiedRecovered
              ? lang === "bn"
                ? "যাচাই শেষ"
                : "Verified"
              : lang === "bn"
                ? "যাচাই বাকি"
                : "Unverified"}
          </Badge>
        </div>
      </div>

      {/* Role permission notice */}
      {!canExecute && (
        <Alert>
          <ShieldAlertIcon />
          <AlertTitle>
            {role === "manager"
              ? lang === "bn"
                ? "ম্যানেজার: শুধু দেখার অনুমতি"
                : "Manager: Read-only"
              : lang === "bn"
                ? "সার্ভিস মালিক: শুধু অনুমোদন"
                : "Owner: Approve only"}
          </AlertTitle>
        </Alert>
      )}

      {/* Recovery Actions Table */}
      <Card>
        <CardContent className="pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{lang === "bn" ? "সমাধান" : "Action"}</TableHead>
                <TableHead>{lang === "bn" ? "অবস্থা" : "Status"}</TableHead>
                <TableHead>{lang === "bn" ? "সিদ্ধান্ত" : "Control"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeScenario.plan.map((act) => (
                <TableRow key={act.id}>
                  <TableCell>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium">{t(act.actionName)}</span>
                      <span className="text-xs text-muted-foreground">{act.target}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        act.status === "executed"
                          ? "default"
                          : act.status === "refused"
                            ? "destructive"
                            : "outline"
                      }
                    >
                      {act.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {act.requiresApproval && act.status === "pending" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!canApprove}
                          onClick={() => approveAction(act.id)}
                        >
                          <CheckCircle2Icon data-icon="inline-start" />
                          {t(UI_TEXT.approveBtn)}
                        </Button>
                      )}
                      {act.status !== "executed" && act.status !== "refused" && (
                        <Button
                          size="sm"
                          disabled={!canExecute}
                          onClick={() => executeAction(act.id)}
                        >
                          <PlayIcon data-icon="inline-start" />
                          {t(UI_TEXT.executeBtn)}
                        </Button>
                      )}
                      {act.status === "executed" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!canExecute}
                          onClick={() => replayAction(act.id)}
                        >
                          <RepeatIcon data-icon="inline-start" />
                          {t(UI_TEXT.replayBtn)}
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
        <CardFooter className="flex flex-wrap justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={!canApprove} onClick={rejectToReview}>
              <XCircleIcon data-icon="inline-start" />
              {t(UI_TEXT.rejectBtn)}
            </Button>
            <Button variant="outline" size="sm" disabled={!canApprove} onClick={escalateIncident}>
              <ShieldAlertIcon data-icon="inline-start" />
              {t(UI_TEXT.escalateBtn)}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={verifyRecovery}
              disabled={!canExecute || activeScenario.verifiedRecovered}
            >
              <ShieldCheckIcon data-icon="inline-start" />
              {t(UI_TEXT.verifyBtn)}
            </Button>
            <Button size="sm" disabled={!canExecute} onClick={closeIncident}>
              <LockIcon data-icon="inline-start" />
              {t(UI_TEXT.closeIncidentBtn)}
            </Button>
          </div>
        </CardFooter>
      </Card>

      {/* Collapsible Safety Checks so page stays clean */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.safetyGatesTitle)}</CardTitle>
        </CardHeader>
        <CardContent>
          <Accordion>
            <AccordionItem value="gates">
              <AccordionTrigger>
                {lang === "bn" ? "সব নিরাপত্তা পরীক্ষা দেখুন" : "View all safety checks"}
              </AccordionTrigger>
              <AccordionContent>
                <div className="grid gap-3 md:grid-cols-2 pt-2">
                  {activeScenario.safetyGates.map((gate) => (
                    <Alert key={gate.id} variant={gate.passed ? "default" : "destructive"}>
                      {gate.passed ? <CheckCircle2Icon /> : <ShieldAlertIcon />}
                      <AlertTitle>{t(gate.name)}</AlertTitle>
                      <AlertDescription>{t(gate.reason)}</AlertDescription>
                    </Alert>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </CardContent>
      </Card>
    </div>
  )
}

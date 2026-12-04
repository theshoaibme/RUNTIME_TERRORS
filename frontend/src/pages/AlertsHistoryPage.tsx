import { BellRingIcon, CheckCircle2Icon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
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

export function AlertsHistoryPage() {
  const { t, lang } = useLanguage()
  const { alerts, activeScenario } = useOps()

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.alertsTitle)}</h1>
      </div>

      {/* 3 Clean Alerts */}
      <div className="grid gap-4 md:grid-cols-3">
        {alerts.map((al) => (
          <Alert key={al.id} variant={al.firing ? "destructive" : "default"}>
            {al.firing ? <BellRingIcon /> : <CheckCircle2Icon />}
            <AlertTitle className="flex items-center justify-between gap-2">
              <span>{t(al.title)}</span>
              <Badge variant={al.firing ? "destructive" : "secondary"}>
                {al.firing
                  ? lang === "bn"
                    ? "সক্রিয়"
                    : "ACTIVE"
                  : lang === "bn"
                    ? "স্বাভাবিক"
                    : "OK"}
              </Badge>
            </AlertTitle>
            <AlertDescription>{t(al.plainMeaning)}</AlertDescription>
          </Alert>
        ))}
      </div>

      {/* Clean 3-column History Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.historyTitle)}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{lang === "bn" ? "সময়" : "Time"}</TableHead>
                <TableHead>{lang === "bn" ? "কে" : "Who"}</TableHead>
                <TableHead>{lang === "bn" ? "কী ঘটেছে" : "What Happened"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeScenario.history.map((evt) => (
                <TableRow key={evt.id}>
                  <TableCell className="font-mono text-xs whitespace-nowrap">
                    {evt.timestamp}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{t(evt.role)}</Badge>
                  </TableCell>
                  <TableCell className="text-sm">{t(evt.note)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

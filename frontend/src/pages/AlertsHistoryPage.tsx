import { BellRingIcon, CheckCircle2Icon, HistoryIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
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
      {/* 3 Required Live Alerts */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <BellRingIcon />
            <CardTitle>{t(UI_TEXT.alertsTitle)}</CardTitle>
          </div>
          <CardDescription>
            {lang === "bn"
              ? "সিস্টেমের স্বাস্থ্য এবং অটোমেশন নিরাপদ আছে কিনা তা এই ৩টি সতর্কতা দিয়ে দেখা হয়।"
              : "Monitors user burn, background worker health, and GitOps controller conflicts."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {alerts.map((al) => (
            <Alert key={al.id} variant={al.firing ? "destructive" : "default"}>
              {al.firing ? <BellRingIcon /> : <CheckCircle2Icon />}
              <AlertTitle className="flex items-center justify-between gap-2">
                <span>{t(al.title)}</span>
                <Badge variant={al.firing ? "destructive" : "secondary"}>
                  {al.firing
                    ? lang === "bn"
                      ? "সক্রিয়"
                      : "FIRING"
                    : lang === "bn"
                      ? "স্বাভাবিক"
                      : "CLEAR"}
                </Badge>
              </AlertTitle>
              <AlertDescription className="flex flex-col gap-1">
                <span>{t(al.plainMeaning)}</span>
                <span className="text-xs opacity-80">
                  {lang === "bn" ? "শর্ত" : "Condition"}: {t(al.condition)} ({al.window})
                </span>
                <span className="text-xs opacity-80">{al.lastChangedAt}</span>
              </AlertDescription>
            </Alert>
          ))}
        </CardContent>
      </Card>

      {/* Platform Health Metrics */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {lang === "bn" ? "প্ল্যাটফর্মের নিজস্ব স্বাস্থ্য" : "Platform Internal Health"}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-sm">
              <span>{lang === "bn" ? "API ইনস্ট্যান্স (২টি সক্রিয়)" : "API Instances (2 Active)"}</span>
              <Badge variant="secondary">100%</Badge>
            </div>
            <Progress value={100} />
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-sm">
              <span>{lang === "bn" ? "ওয়ার্কার কিউ স্বাস্থ্য" : "Worker Queue Health"}</span>
              <Badge variant="secondary">98%</Badge>
            </div>
            <Progress value={98} />
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-sm">
              <span>{lang === "bn" ? "টেলিমেট্রি সংযোগ" : "Telemetry Pipeline"}</span>
              <Badge variant="secondary">99%</Badge>
            </div>
            <Progress value={99} />
          </div>
        </CardContent>
      </Card>

      {/* Persistent Decision History */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <HistoryIcon />
            <CardTitle>{t(UI_TEXT.historyTitle)}</CardTitle>
          </div>
          <CardDescription>
            {lang === "bn"
              ? "প্রতিটি সিদ্ধান্ত ব্রাউজারে সংরক্ষিত থাকে — রিফ্রেশ করলেও মুছে যায় না।"
              : "Every decision persists across page refreshes with actor, role, and UTC+6 time."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{lang === "bn" ? "সময় (UTC+6)" : "Time (UTC+6)"}</TableHead>
                <TableHead>{lang === "bn" ? "ভূমিকা" : "Role"}</TableHead>
                <TableHead>{lang === "bn" ? "ঘটনা" : "Event"}</TableHead>
                <TableHead>{lang === "bn" ? "বিবরণ" : "Note"}</TableHead>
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
                  <TableCell className="font-mono text-xs">{evt.eventType}</TableCell>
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

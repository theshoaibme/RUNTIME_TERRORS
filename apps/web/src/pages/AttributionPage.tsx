import { useState } from "react"
import { CheckCircle2Icon, Edit3Icon, XCircleIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"

export function AttributionPage() {
  const { t, lang } = useLanguage()
  const { activeScenario, correctAttribution } = useOps()
  const attr = activeScenario.attribution

  const [open, setOpen] = useState(false)
  const [objName, setObjName] = useState(attr.objectName)
  const [field, setField] = useState(attr.field)
  const [note, setNote] = useState("")

  const handleSave = () => {
    if (!objName.trim() || !field.trim()) return
    correctAttribution(objName.trim(), field.trim(), note.trim() || "Updated by operator")
    setOpen(false)
    setNote("")
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.attrTitle)}</h1>
          <p className="text-sm text-muted-foreground">{t(UI_TEXT.attrSub)}</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger render={<Button variant="outline" size="sm" />}>
            <Edit3Icon data-icon="inline-start" />
            {t(UI_TEXT.correctCauseBtn)}
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t(UI_TEXT.correctCauseBtn)}</DialogTitle>
              <DialogDescription>
                {lang === "bn"
                  ? "এআই ভুল করলে সঠিক তথ্য লিখুন।"
                  : "Update the cause if AI guessed wrong."}
              </DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="corr-obj">
                  {lang === "bn" ? "সার্ভিস / অবজেক্ট" : "Object Name"}
                </FieldLabel>
                <Input
                  id="corr-obj"
                  value={objName}
                  onChange={(e) => setObjName(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="corr-field">
                  {lang === "bn" ? "ফিল্ড" : "Field"}
                </FieldLabel>
                <Input
                  id="corr-field"
                  value={field}
                  onChange={(e) => setField(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="corr-note">
                  {lang === "bn" ? "কারণ" : "Note"}
                </FieldLabel>
                <Textarea
                  id="corr-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t(UI_TEXT.cancel)}
              </Button>
              <Button onClick={handleSave}>
                {lang === "bn" ? "সংরক্ষণ" : "Save"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Main Cause Summary */}
      <Alert>
        <CheckCircle2Icon />
        <AlertTitle>
          {attr.objectKind}/{attr.objectName} ({attr.field})
        </AlertTitle>
        <AlertDescription className="flex flex-col gap-2">
          <span>{t(attr.plainReason)}</span>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="outline">{attr.previousValue}</Badge>
            <span>→</span>
            <Badge variant="destructive">{attr.currentValue}</Badge>
            <span className="text-muted-foreground">
              • {attr.author} ({attr.committedAt})
            </span>
          </div>
        </AlertDescription>
      </Alert>

      {/* Proof Tabs */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {lang === "bn" ? "প্রমাণ (লগ ও মেট্রিক)" : "Supporting Proof"}
          </CardTitle>
          <CardDescription>
            {lang === "bn" ? "সিস্টেম যে তথ্যের ওপর ভিত্তি করে সিদ্ধান্ত নিয়েছে।" : "Evidence behind this finding."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="metric">
            <TabsList>
              <TabsTrigger value="metric">{lang === "bn" ? "মেট্রিক" : "Metric"}</TabsTrigger>
              <TabsTrigger value="log">{lang === "bn" ? "লগ" : "Log"}</TabsTrigger>
              <TabsTrigger value="trace">{lang === "bn" ? "ট্রেস" : "Trace"}</TabsTrigger>
            </TabsList>
            <TabsContent value="metric">
              <pre className="rounded-lg bg-muted p-3 font-mono text-xs overflow-x-auto">
                {attr.evidenceMetric}
              </pre>
            </TabsContent>
            <TabsContent value="log">
              <pre className="rounded-lg bg-muted p-3 font-mono text-xs overflow-x-auto">
                {attr.evidenceLog}
              </pre>
            </TabsContent>
            <TabsContent value="trace">
              <pre className="rounded-lg bg-muted p-3 font-mono text-xs overflow-x-auto">
                {attr.evidenceTrace}
              </pre>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Ruled Out */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.ruledOutTitle)}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {attr.ruledOut.map((item, idx) => (
            <div key={idx} className="flex items-center gap-2 text-sm text-muted-foreground">
              <XCircleIcon className="shrink-0" />
              <span>{t(item)}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

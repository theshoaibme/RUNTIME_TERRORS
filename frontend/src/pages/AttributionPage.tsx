import { useState } from "react"
import { CheckCircle2Icon, Edit3Icon, FileCode2Icon, XCircleIcon } from "lucide-react"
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
  CardFooter,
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
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCode2Icon />
              <CardTitle>{t(UI_TEXT.attrTitle)}</CardTitle>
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
                      ? "এআই ভুল করলে সঠিক অবজেক্ট ও কারণ লিখে দিন। এটি ইতিহাসে সংরক্ষিত থাকবে।"
                      : "If the AI guessed wrong, record the real object and reason. Saved to audit history."}
                  </DialogDescription>
                </DialogHeader>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="corr-obj">
                      {lang === "bn" ? "সঠিক অবজেক্টের নাম" : "Correct Object Name"}
                    </FieldLabel>
                    <Input
                      id="corr-obj"
                      value={objName}
                      onChange={(e) => setObjName(e.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="corr-field">
                      {lang === "bn" ? "সঠিক ফিল্ড" : "Correct Field"}
                    </FieldLabel>
                    <Input
                      id="corr-field"
                      value={field}
                      onChange={(e) => setField(e.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="corr-note">
                      {lang === "bn" ? "সংশোধনের কারণ" : "Correction Note"}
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
                    {lang === "bn" ? "সংরক্ষণ করুন" : "Save Correction"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
          <CardDescription>{t(UI_TEXT.attrSub)}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Alert>
            <CheckCircle2Icon />
            <AlertTitle>
              {attr.objectKind}/{attr.objectName}
            </AlertTitle>
            <AlertDescription>{t(attr.plainReason)}</AlertDescription>
          </Alert>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader>
                <CardDescription>{lang === "bn" ? "পরিবর্তিত ফিল্ড" : "Changed Field"}</CardDescription>
                <CardTitle className="text-sm font-mono break-all">{attr.field}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>{lang === "bn" ? "মান পরিবর্তন" : "Value Diff"}</CardDescription>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Badge variant="outline">{attr.previousValue}</Badge>
                  <span>→</span>
                  <Badge variant="destructive">{attr.currentValue}</Badge>
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>{lang === "bn" ? "কে পরিবর্তন করেছেন" : "Author & Commit"}</CardDescription>
                <CardTitle className="text-sm">{attr.author}</CardTitle>
                <CardDescription className="font-mono text-xs">{attr.commitSha}</CardDescription>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>{lang === "bn" ? "সময় (UTC+6)" : "Committed At"}</CardDescription>
                <CardTitle className="text-sm">{attr.committedAt}</CardTitle>
              </CardHeader>
            </Card>
          </div>

          {/* Evidence Tabs */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {lang === "bn" ? "সমর্থনকারী প্রমাণ (লগ, মেট্রিক ও ট্রেস)" : "Supporting Evidence"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="metric">
                <TabsList>
                  <TabsTrigger value="metric">{lang === "bn" ? "মেট্রিক" : "Metric"}</TabsTrigger>
                  <TabsTrigger value="log">{lang === "bn" ? "লগ লাইন" : "Log Line"}</TabsTrigger>
                  <TabsTrigger value="trace">{lang === "bn" ? "ট্রেস স্প্যান" : "Trace Span"}</TabsTrigger>
                  <TabsTrigger value="query">{lang === "bn" ? "লাইভ কোয়েরি" : "Query"}</TabsTrigger>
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
                <TabsContent value="query">
                  <pre className="rounded-lg bg-muted p-3 font-mono text-xs overflow-x-auto">
                    {attr.evidenceQuery}
                  </pre>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Ruled-out alternatives */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t(UI_TEXT.ruledOutTitle)}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {attr.ruledOut.map((item, idx) => (
                <div key={idx} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <XCircleIcon className="mt-0.5 shrink-0" />
                  <span>{t(item)}</span>
                </div>
              ))}
            </CardContent>
            <CardFooter className="text-xs text-muted-foreground">
              {lang === "bn"
                ? "প্রমাণ ছাড়া কোনো সার্ভিসকে দায়ী করা হয় না।"
                : "No service is blamed without concrete metric, log, and trace evidence."}
            </CardFooter>
          </Card>
        </CardContent>
      </Card>
    </div>
  )
}

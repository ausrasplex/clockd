import Link from "next/link"
import { redirect } from "next/navigation"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { WeekEditor } from "@/components/week/week-editor"
import { requireUser } from "@/lib/dal"
import { editorSetup } from "@/lib/editor-data"
import { addDays, isDateStr, periodEnd, periodRange, today } from "@/lib/hours"
import { getSettings } from "@/lib/settings"
import { canWorkerEdit, periodNoun, periodOfSheet, sheetFor } from "@/lib/timesheets"
import { saveDayAction, sendSheetAction } from "./actions"

export const metadata = { title: "This Week · Clock'd" }

export default async function WeekPage({ searchParams }: PageProps<"/week">) {
  const me = await requireUser()
  const sp = await searchParams
  const now = today()
  // ?w= is any date in the period to show (a week or a fortnight); today's by default
  const date = typeof sp.w === "string" && isDateStr(sp.w) ? sp.w : now
  if (date > addDays(now, 14)) redirect("/week") // a period or so ahead at most

  const sheet = await sheetFor(me.id, date)
  const p = periodOfSheet(sheet)
  const noun = periodNoun(p.days)
  if (!canWorkerEdit(sheet)) redirect(`/timesheets/${sheet.id}`)
  const s = await getSettings()
  const setup = await editorSetup(sheet)
  const current = p.start <= now && now <= periodEnd(p)

  return (
    <>
      <PageHeader
        title={current ? `This ${noun}` : `${noun} of ${periodRange(p)}`}
        subtitle={`${periodRange(p)} · ${sheet.status === "SENT_BACK" ? "Sent back: fix it and send again" : "Draft, saves as you go"}`}
        actions={
          <span className="flex gap-1.5">
            <Button asChild variant="outline" size="icon-sm" aria-label={`${noun} before`}>
              <Link href={`/week?w=${addDays(p.start, -1)}`}>
                <ChevronLeft />
              </Link>
            </Button>
            {!current ? (
              <Button asChild variant="outline" size="icon-sm" aria-label={`${noun} after`}>
                <Link href={`/week?w=${addDays(periodEnd(p), 1)}`}>
                  <ChevronRight />
                </Link>
              </Button>
            ) : null}
          </span>
        }
      />
      <PageBody className="max-w-[640px]">
        {sheet.status === "SENT_BACK" && sheet.sendBackNote ? (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">Sent back: “{sheet.sendBackNote}”</p>
        ) : null}
        <WeekEditor setup={setup} sendTo={s.sendTo} saveDay={saveDayAction} send={sendSheetAction} />
      </PageBody>
    </>
  )
}

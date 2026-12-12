import Link from "next/link"
import { redirect } from "next/navigation"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Notice } from "@/components/auth-card"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { WeekEditor } from "@/components/week/week-editor"
import { requireUser } from "@/lib/dal"
import { daysOf, editorSetup } from "@/lib/editor-data"
import { addDays, dayLong, isDateStr, periodEnd, periodRange, today } from "@/lib/hours"
import { getSettings } from "@/lib/settings"
import { PLAN_AHEAD_DAYS, canWorkerEdit, isPlanned, loadSheet, periodNoun, periodOfSheet, sheetCovering, sheetFor } from "@/lib/timesheets"
import { syncSheetHolidays } from "@/lib/holidays"
import { confirmLeaveAction, dropLeaveDayAction, saveDayAction, sendSheetAction } from "./actions"

export const metadata = { title: "This Week · Clock'd" }

export default async function WeekPage({ searchParams }: PageProps<"/week">) {
  const me = await requireUser()
  const sp = await searchParams
  const now = today()
  // ?w= is any date in the period to show (a week or a fortnight); today's by default. Up to ~6 months ahead, for planning.
  const date = typeof sp.w === "string" && isDateStr(sp.w) ? sp.w : now
  if (date > addDays(now, PLAN_AHEAD_DAYS)) redirect("/week")

  let sheet = await sheetFor(me.id, date)
  if (await syncSheetHolidays(sheet.id)) sheet = (await loadSheet(sheet.id))!
  const p = periodOfSheet(sheet)
  const noun = periodNoun(p.days)
  if (!canWorkerEdit(sheet)) redirect(`/timesheets/${sheet.id}`)
  const s = await getSettings()
  const setup = await editorSetup(sheet)
  const current = p.start <= now && now <= periodEnd(p)
  const planned = isPlanned(sheet, now)
  const next = addDays(periodEnd(p), 1)

  if (planned) setup.planned = { startsOn: p.start }
  // the period before, so an empty one can start as a copy of it (a regular roster, planned ahead)
  const before = await sheetCovering(me.id, addDays(p.start, -1))
  const prev = before ? await loadSheet(before.id) : null
  if (prev?.days.some((d) => d.entries.length)) setup.previous = { periodStart: periodOfSheet(prev).start, periodDays: prev.periodDays, days: daysOf(prev) }

  return (
    <>
      <PageHeader
        title={current ? `This ${noun}` : `${noun} of ${periodRange(p)}`}
        subtitle={`${periodRange(p)} · ${
          sheet.status === "SENT_BACK" ? "Sent back: fix it and send again" : planned ? `Planned ahead · starts ${dayLong(p.start)}` : "Draft, saves as you go"
        }`}
        actions={
          <span className="flex gap-1.5">
            {!current ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/week">Today</Link>
              </Button>
            ) : null}
            <Button asChild variant="outline" size="icon-sm" aria-label={`${noun} before`}>
              <Link href={`/week?w=${addDays(p.start, -1)}`}>
                <ChevronLeft />
              </Link>
            </Button>
            {next <= addDays(now, PLAN_AHEAD_DAYS) ? (
              <Button asChild variant="outline" size="icon-sm" aria-label={`${noun} after`}>
                <Link href={`/week?w=${next}`}>
                  <ChevronRight />
                </Link>
              </Button>
            ) : null}
          </span>
        }
      />
      <PageBody className="max-w-[640px]">
        {sp.leave === "approved" ? <Notice>Leave added. Confirm it below when you&apos;re sure it&apos;s still on.</Notice> : null}
        {sp.leave === "asked" ? <Notice>Leave sent for approval. Once an admin approves it, it shows up on these days.</Notice> : null}
        {sp.leave && sp.holidays ? <Notice>{holidayNote(String(sp.holidays))}</Notice> : null}
        {sheet.status === "SENT_BACK" && sheet.sendBackNote ? (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">Sent back: “{sheet.sendBackNote}”</p>
        ) : null}
        <WeekEditor key={sheet.id} setup={setup} sendTo={s.sendTo} saveDay={saveDayAction} send={sendSheetAction} confirmLeave={confirmLeaveAction} dropLeaveDay={dropLeaveDayAction} />
      </PageBody>
    </>
  )
}

const holidayNote = (n: string) => `${n === "1" ? "1 day was a public holiday" : `${n} days were public holidays`}, so ${n === "1" ? "it's" : "they're"} not counted as leave.`

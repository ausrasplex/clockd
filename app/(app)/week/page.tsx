import Link from "next/link"
import { redirect } from "next/navigation"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { WeekEditor } from "@/components/week/week-editor"
import { requireUser } from "@/lib/dal"
import { editorSetup } from "@/lib/editor-data"
import { addDays, isDateStr, mondayOf, today, weekRange } from "@/lib/hours"
import { getSettings } from "@/lib/settings"
import { canWorkerEdit, sheetFor } from "@/lib/timesheets"
import { saveDayAction, sendSheetAction } from "./actions"

export const metadata = { title: "This week · Clock'd" }

export default async function WeekPage({ searchParams }: PageProps<"/week">) {
  const me = await requireUser()
  const sp = await searchParams
  const now = today()
  const monday = typeof sp.w === "string" && isDateStr(sp.w) ? mondayOf(sp.w) : mondayOf(now)
  if (monday > mondayOf(addDays(now, 7))) redirect("/week") // a week or so ahead at most

  const sheet = await sheetFor(me.id, monday)
  if (!canWorkerEdit(sheet)) redirect(`/timesheets/${sheet.id}`)
  const s = await getSettings()
  const setup = await editorSetup(sheet)
  const current = monday === mondayOf(now)

  return (
    <>
      <PageHeader
        title={current ? "This week" : `Week of ${weekRange(monday)}`}
        subtitle={`${weekRange(monday)} · ${sheet.status === "SENT_BACK" ? "Sent back: fix it and send again" : "Draft, saves as you go"}`}
        actions={
          <span className="flex gap-1.5">
            <Button asChild variant="outline" size="icon-sm" aria-label="Week before">
              <Link href={`/week?w=${addDays(monday, -7)}`}>
                <ChevronLeft />
              </Link>
            </Button>
            {!current ? (
              <Button asChild variant="outline" size="icon-sm" aria-label="Week after">
                <Link href={`/week?w=${addDays(monday, 7)}`}>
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

import Link from "next/link"
import { CalendarX2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Notice } from "@/components/auth-card"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/dal"
import { showHours, today, toDb } from "@/lib/hours"
import { leaveTotal } from "@/lib/leave-days"
import { daysOfRequest, leaveSpan } from "@/lib/leave"
import { ActionButton, RowMenu } from "../admin/forms"
import { cancelMyLeave } from "./actions"
import { LeavePill, leaveLine } from "./leave-row"

export const metadata = { title: "Leave · Clock'd" }

export default async function LeavePage({ searchParams }: PageProps<"/leave">) {
  const me = await requireUser()
  const sp = await searchParams
  const now = today()
  const all = await db.leaveRequest.findMany({ where: { userId: me.id }, orderBy: { fromDate: "asc" }, include: { type: { select: { name: true } }, decidedBy: { select: { name: true } } } })
  const coming = all.filter((r) => (r.status === "APPROVED" || r.status === "PENDING") && r.toDate >= toDb(now))
  const past = all.filter((r) => !coming.includes(r)).reverse()
  const approvedHours = coming.filter((r) => r.status === "APPROVED").reduce((t, r) => t + leaveTotal(daysOfRequest(r)), 0)
  const pending = coming.filter((r) => r.status === "PENDING")
  const next = coming.find((r) => r.status === "APPROVED")
  // approved leave already taken this financial year (1 July to today), counted by day
  const fyStartYear = Number(now.slice(5, 7)) >= 7 ? Number(now.slice(0, 4)) : Number(now.slice(0, 4)) - 1
  const fyStart = `${fyStartYear}-07-01`
  const takenDays = all.filter((r) => r.status === "APPROVED").flatMap((r) => daysOfRequest(r).filter((d) => d.date >= fyStart && d.date <= now))
  const takenHours = leaveTotal(takenDays)

  return (
    <>
      <PageHeader title="Leave" subtitle="Ask for leave, see what's approved, and cancel if plans change." />
      <PageBody>
        {sp.done === "approved" ? <Notice>Added. It&apos;s on your timesheets; confirm it in that week.{sp.skipped ? ` ${sp.skipped} day(s) were on a timesheet already sent.` : ""}</Notice> : null}
        {sp.done === "asked" ? <Notice>Sent for approval. You&apos;ll get an email when an admin decides.</Notice> : null}
        {sp.holidays ? <Notice>{holidayNote(String(sp.holidays))}</Notice> : null}
        <Hero
          eyebrow="Your leave"
          title={next ? `Next: ${next.type.name}, ${leaveSpan(daysOfRequest(next))}` : pending.length ? "Waiting for approval" : "No leave coming up"}
          action={
            <Button asChild variant="outline" className="h-12 border-0 bg-white text-[15px] text-ink hover:bg-white/90">
              <Link href="/leave/new">
                <Plus />
                Apply for Leave
              </Link>
            </Button>
          }
        >
          <Tile tone="a3" label="Approved, coming up" value={`${showHours(approvedHours)}h`} caption={`${coming.filter((r) => r.status === "APPROVED").length} booked`} />
          <Tile tone="a2" label="Waiting for approval" value={String(pending.length)} caption={pending.length === 1 ? "request" : "requests"} />
          <Tile tone="a1" label="Taken this FY" value={`${showHours(takenHours)}h`} caption={`${takenDays.length} day${takenDays.length === 1 ? "" : "s"} since 1 July`} />
        </Hero>

        <Panel title="Coming up">
          {coming.length ? (
            <ul className="flex flex-col">
              {coming.map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-bold">{r.type.name}</span>
                    <span className="text-xs text-muted-foreground">{leaveLine(leaveSpan(daysOfRequest(r)), daysOfRequest(r))}</span>
                    {r.note ? <span className="truncate text-xs text-muted-foreground">“{r.note}”</span> : null}
                  </span>
                  <LeavePill status={r.status} />
                  <ActionButton
                    variant="destructive"
                    size="sm"
                    className="hidden sm:inline-flex"
                    run={cancelMyLeave.bind(null, r.id)}
                    confirm={`Cancel your ${r.type.name.toLowerCase()} for ${leaveSpan(daysOfRequest(r))}? It comes off your timesheets.`}
                  >
                    Cancel
                  </ActionButton>
                  <span className="sm:hidden">
                    <RowMenu
                      label={`Options for ${r.type.name}, ${leaveSpan(daysOfRequest(r))}`}
                      items={[{ label: "Cancel Leave", icon: <CalendarX2 />, danger: true, run: cancelMyLeave.bind(null, r.id), confirm: `Cancel your ${r.type.name.toLowerCase()} for ${leaveSpan(daysOfRequest(r))}? It comes off your timesheets.` }]}
                    />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing booked. Apply for Leave to ask for some.</p>
          )}
        </Panel>

        {past.length ? (
          <Panel title="Past and cancelled">
            <ul className="flex flex-col">
              {past.slice(0, 40).map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-bold">{r.type.name}</span>
                    <span className="text-xs text-muted-foreground">{leaveLine(leaveSpan(daysOfRequest(r)), daysOfRequest(r))}</span>
                    {r.status === "DECLINED" && r.decisionNote ? <span className="truncate text-xs text-muted-foreground">“{r.decisionNote}”</span> : null}
                  </span>
                  <LeavePill status={r.status} />
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}
      </PageBody>
    </>
  )
}

const holidayNote = (n: string) => `${n === "1" ? "1 day was a public holiday" : `${n} days were public holidays`}, so ${n === "1" ? "it's" : "they're"} not counted as leave.`

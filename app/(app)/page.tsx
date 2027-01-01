import Link from "next/link"
import { ChevronRight, ClipboardList, Plane, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { StatusPill } from "@/components/status"
import { db } from "@/lib/db"
import { can, requireUser } from "@/lib/dal"
import { dayLong, fromDb, hoursLabel, toDb, today, paidMin } from "@/lib/hours"
import { loadSheet, periodNoun, rangeOf, sheetFor, totalsOf, paidOf } from "@/lib/timesheets"
import { syncSheetHolidays } from "@/lib/holidays"
import { when } from "@/lib/email-html"
import { daysOfRequest, leaveSpan } from "@/lib/leave"

export const metadata = { title: "Clock'd" }

export default async function HomePage() {
  const me = await requireUser()
  const now = today()
  let sheet = await sheetFor(me.id, now)
  if (await syncSheetHolidays(sheet.id)) sheet = (await loadSheet(sheet.id))!
  const start = sheet.periodStart
  const noun = periodNoun(sheet.periodDays)
  const t = await totalsOf(sheet)
  // the current period's card already covers it when it's this one that was sent back
  const sentBack = await db.timesheet.findMany({ where: { userId: me.id, status: "SENT_BACK", periodStart: { not: start } }, orderBy: { periodStart: "desc" } })
  const past = await db.timesheet.findMany({
    where: { userId: me.id, periodStart: { lt: start }, status: { not: "DRAFT" } },
    orderBy: { periodStart: "desc" },
    take: 4,
  })
  const [sentCount, lastSent] = await Promise.all([
    db.timesheet.count({ where: { userId: me.id, status: { not: "DRAFT" } } }),
    db.timesheet.findFirst({ where: { userId: me.id, sentAt: { not: null } }, orderBy: { sentAt: "desc" }, select: { sentAt: true } }),
  ])
  const days = sheet.days.filter((d) => d.entries.length).length
  const jobs = new Set(sheet.days.flatMap((d) => d.entries.map((e) => e.jobId ?? e.jobLabel))).size
  const sent = sheet.status === "SENT"

  return (
    <>
      <PageHeader title={`Hi, ${me.name.split(" ")[0]}`} subtitle={dayLong(now)} />
      <PageBody>
        {sentBack.map((s) => (
          <section key={s.id} className="flex flex-col gap-2.5 rounded-3xl bg-danger-soft p-5">
            <p className="text-xs font-extrabold tracking-[0.08em] text-danger uppercase">Sent back by an admin</p>
            <p className="text-[20px] font-extrabold">{periodNoun(s.periodDays)} of {rangeOf(s)} needs a fix</p>
            {s.sendBackNote ? <p className="rounded-xl bg-surface px-3.5 py-3 text-sm">“{s.sendBackNote}”</p> : null}
            <p className="text-xs text-muted-foreground">It&apos;s unlocked again. Change it and press Send.</p>
            <Button asChild>
              <Link href={`/week?w=${fromDb(s.periodStart)}`}>Fix and Resend</Link>
            </Button>
          </section>
        ))}

        <Hero
          eyebrow={`${noun} of ${rangeOf(sheet)}`}
          title={sent ? "Sent. Nice work." : sheet.status === "SENT_BACK" ? "Sent back for a fix." : days ? `Draft started. ${days} ${days === 1 ? "day" : "days"} logged.` : "Nothing logged yet this week."}
          line={sent ? `Sent ${sheet.sentAt ? when(sheet.sentAt) : ""}.` : sheet.status === "SENT_BACK" ? "Change it and press Send again." : `Fill in the rest of the ${noun.toLowerCase()}, then press Send.`}
          action={
            <Button asChild variant="secondary" className="bg-surface text-ink">
              <Link href={sent ? `/timesheets/${sheet.id}` : "/week"}>
                {sent ? "See What Was Sent" : days ? "Continue This Week" : "Start This Week"}
                <ChevronRight />
              </Link>
            </Button>
          }
        >
          <Tile tone="a1" label={`This ${noun.toLowerCase()}`} value={hoursLabel(paidOf(sheet, t))} />
          <Tile tone="a2" label="Overtime" value={hoursLabel(t.otMin)} />
          <Tile tone="a3" label="Jobs" value={String(jobs)} />
        </Hero>

        <LeaveCard userId={me.id} admin={can(me, "leave", "manage")} />

        <HomeCard
          icon={<ClipboardList className="size-5" />}
          tone="bg-a2"
          title="Timesheets"
          line={sentCount ? `${sentCount} sent${lastSent?.sentAt ? ` · last on ${dayShortDate(lastSent.sentAt)}` : ""}` : "No timesheets"}
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/timesheets">See All</Link>
            </Button>
          }
        >
          {past.length ? (
            <ul className="flex flex-col">
              {past.map((s) => (
                <li key={s.id} className="border-t border-line">
                  <Link href={`/timesheets/${s.id}`} className="lift flex items-center gap-3 py-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[15px] font-bold">
                        {periodNoun(s.periodDays)} of {rangeOf(s)}
                      </span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        {s.emailStatus === "FAILED" ? <TriangleAlert className="size-3.5 text-danger" /> : null}
                        {s.sentAt ? `Sent ${when(s.sentAt)}` : ""}
                      </span>
                    </span>
                    <StatusPill sheet={s} />
                    <span className="w-14 text-right text-[15px] font-extrabold tabular-nums">{hoursLabel(paidMin(s))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </HomeCard>
      </PageBody>
    </>
  )
}

/** Leave on Home: what's next (or a way to ask), and for those who approve leave, requests waiting for them. */
async function LeaveCard({ userId, admin }: { userId: string; admin: boolean }) {
  const now = toDb(today())
  const [next, pending, toDecide] = await Promise.all([
    db.leaveRequest.findFirst({ where: { userId, status: "APPROVED", toDate: { gte: now } }, orderBy: { fromDate: "asc" }, include: { type: { select: { name: true } } } }),
    db.leaveRequest.count({ where: { userId, status: "PENDING" } }),
    admin ? db.leaveRequest.count({ where: { status: "PENDING" } }) : Promise.resolve(0),
  ])
  return (
    <HomeCard
      icon={<Plane className="size-5" />}
      tone="bg-a1"
      title="Leave"
      line={`${next ? `Next: ${next.type.name}, ${leaveSpan(daysOfRequest(next))}` : "Nothing booked"}${pending ? ` · ${pending} waiting` : ""}`}
      action={
        <Button asChild size="sm" variant="outline">
          <Link href="/leave">See All</Link>
        </Button>
      }
    >
      {toDecide ? (
        <Button asChild size="sm" className="mt-1 w-full">
          <Link href="/admin/leave">
            Decide {toDecide} Request{toDecide === 1 ? "" : "s"}
          </Link>
        </Button>
      ) : null}
    </HomeCard>
  )
}

/** A Home card: a coloured icon, a title with one line under it, a small button on the far right, and anything below. */
function HomeCard({ icon, tone, title, line, action, children }: { icon: React.ReactNode; tone: string; title: string; line: string; action: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-3xl bg-surface py-3.5 pr-3.5 pl-4">
      <div className="flex items-center gap-3">
        <span className={`flex size-11 flex-none items-center justify-center rounded-[14px] text-on-a ${tone}`}>{icon}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-base font-extrabold">{title}</span>
          <span className="truncate text-[13px] text-muted-foreground">{line}</span>
        </span>
        <span className="flex-none">{action}</span>
      </div>
      {children}
    </section>
  )
}

/** "Mon 30 Nov" */
const dayShortDate = (d: Date) => d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: process.env.TZ || "Australia/Melbourne" }).replace(",", "")

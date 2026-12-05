import Link from "next/link"
import { ChevronRight, Mail, Plane, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { StatusPill } from "@/components/status"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/dal"
import { dayLong, fromDb, hoursLabel, toDb, today } from "@/lib/hours"
import { periodNoun, rangeOf, sheetFor, totalsOf } from "@/lib/timesheets"
import { when } from "@/lib/email-html"
import { daysOfRequest, leaveSpan } from "@/lib/leave"

export const metadata = { title: "Clock'd" }

export default async function HomePage() {
  const me = await requireUser()
  const now = today()
  const sheet = await sheetFor(me.id, now)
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
          <Tile tone="a1" label={`This ${noun.toLowerCase()}`} value={hoursLabel(t.totalMin)} />
          <Tile tone="a2" label="Overtime" value={hoursLabel(t.otMin)} />
          <Tile tone="a3" label="Jobs" value={String(jobs)} />
        </Hero>

        <LeaveCard userId={me.id} admin={me.role === "ADMIN"} />

        <Panel
          title="My timesheets"
          action={
            <Link href="/timesheets" className="text-[13px] font-bold text-muted-foreground hover:text-ink">
              See all
            </Link>
          }
        >
          {past.length ? (
            <ul className="flex flex-col">
              {past.map((s) => (
                <li key={s.id} className="border-t border-line first:border-t-0">
                  <Link href={`/timesheets/${s.id}`} className="lift flex items-center gap-3 py-3">
                    <span className="flex size-10 flex-none items-center justify-center rounded-full bg-surface2">
                      {s.emailStatus === "FAILED" ? <TriangleAlert className="size-5 text-danger" /> : <Mail className="size-5" />}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[15px] font-bold">{rangeOf(s)}</span>
                      <span className="text-xs text-muted-foreground">{s.sentAt ? `Sent ${when(s.sentAt)}` : ""}</span>
                    </span>
                    <StatusPill sheet={s} className="hidden sm:inline-flex" />
                    <span className="text-[15px] font-extrabold tabular-nums">{hoursLabel(s.totalMin)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Timesheets you send show up here.</p>
          )}
        </Panel>
      </PageBody>
    </>
  )
}

/** Leave on Home: what's next (or a way to ask), and for admins, requests waiting for them. */
async function LeaveCard({ userId, admin }: { userId: string; admin: boolean }) {
  const now = toDb(today())
  const [next, pending, toDecide] = await Promise.all([
    db.leaveRequest.findFirst({ where: { userId, status: "APPROVED", toDate: { gte: now } }, orderBy: { fromDate: "asc" }, include: { type: { select: { name: true } } } }),
    db.leaveRequest.count({ where: { userId, status: "PENDING" } }),
    admin ? db.leaveRequest.count({ where: { status: "PENDING" } }) : Promise.resolve(0),
  ])
  return (
    <section className="flex flex-wrap items-center gap-3 rounded-3xl bg-surface p-4">
      <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-a1 text-on-a">
        <Plane className="size-5" />
      </span>
      <span className="flex min-w-0 flex-[1_1_200px] flex-col gap-0.5">
        <span className="text-[15px] font-extrabold">Leave</span>
        <span className="truncate text-xs text-muted-foreground">
          {next ? `Next: ${next.type.name}, ${leaveSpan(daysOfRequest(next))}` : "Nothing booked"}
          {pending ? ` · ${pending} waiting for approval` : ""}
        </span>
      </span>
      <span className="flex flex-wrap gap-2">
        {toDecide ? (
          <Button asChild size="sm">
            <Link href="/admin/leave">
              {toDecide} to Decide
            </Link>
          </Button>
        ) : null}
        <Button asChild size="sm" variant="outline">
          <Link href="/leave">{next || pending ? "My Leave" : "Apply for Leave"}</Link>
        </Button>
      </span>
    </section>
  )
}

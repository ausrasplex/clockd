import Link from "next/link"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { StatusPill } from "@/components/status"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/dal"
import { fromDb, hoursLabel, toDb, today, paidMin } from "@/lib/hours"
import { rangeOf } from "@/lib/timesheets"
import { when } from "@/lib/email-html"
import { readQuery } from "@/lib/search-query"
import { matches, matchLines, searchWhere, SEARCH_DAYS } from "@/lib/timesheet-search"
import { TimesheetSearch } from "@/components/smart-search"
import { MatchLines } from "@/components/match-lines"

export const metadata = { title: "Timesheets · Clock'd" }

export default async function MyTimesheetsPage({ searchParams }: PageProps<"/timesheets">) {
  const me = await requireUser()
  const sp = await searchParams
  const raw = typeof sp.q === "string" ? sp.q.trim().slice(0, 120) : ""
  const query = readQuery(raw, today())
  const searching = Boolean(raw)
  const found = await db.timesheet.findMany({
    where: { AND: [{ userId: me.id, OR: [{ status: { not: "DRAFT" } }, { totalMin: { gt: 0 } }] }, searchWhere(query, { people: false })] },
    orderBy: { periodStart: "desc" },
    take: 200,
    include: { days: SEARCH_DAYS },
  })
  const sheets = searching ? found.filter((s) => matches(s, query)) : found
  // the financial year so far (1 July to today), from timesheets that have gone to payroll
  const now = today()
  const fyStartYear = Number(now.slice(5, 7)) >= 7 ? Number(now.slice(0, 4)) : Number(now.slice(0, 4)) - 1
  const fyStart = `${fyStartYear}-07-01`
  const fy = await db.timesheet.aggregate({
    where: { userId: me.id, status: "SENT", periodStart: { gte: toDb(fyStart) } },
    _sum: { normalMin: true, otMin: true, ot15Min: true, ot2Min: true, leaveMin: true, unpaidMin: true },
    _count: true,
  })
  const normal = fy._sum.normalMin ?? 0
  const ot = fy._sum.otMin ?? 0
  const unpaid = fy._sum.unpaidMin ?? 0
  const leave = (fy._sum.leaveMin ?? 0) - unpaid
  const split = (fy._sum.ot2Min ?? 0) > 0
  return (
    <>
      <PageHeader title="Timesheets" subtitle="Every week you've started or sent, newest first." />
      <PageBody>
        <Hero
          eyebrow={`Financial year ${fyStartYear}–${String(fyStartYear + 1).slice(2)} · so far`}
          title={`${hoursLabel(normal + ot + leave)} this financial year`}
          line={`From ${fy._count} sent timesheet${fy._count === 1 ? "" : "s"} since 1 July ${fyStartYear}${split ? ` · overtime 1.5× ${hoursLabel(fy._sum.ot15Min ?? 0)}, 2× ${hoursLabel(fy._sum.ot2Min ?? 0)}` : ""}`}
        >
          <Tile tone="a1" label="Normal" value={hoursLabel(normal)} />
          <Tile tone="a2" label="Overtime" value={hoursLabel(ot)} />
          <Tile tone="a3" label="Leave" value={hoursLabel(leave)} caption={unpaid ? `Plus ${hoursLabel(unpaid)} unpaid` : undefined} />
        </Hero>
        <Panel>
          <form action="/timesheets" role="search">
            <TimesheetSearch scope="mine" defaultValue={raw} placeholder="Search dates, sites, leave or notes" />
          </form>
          {searching ? (
            <p className="text-[13px] text-muted-foreground">
              <b className="text-ink">{sheets.length === 1 ? "1 timesheet" : `${sheets.length} timesheets`}</b>
              {query.span ? ` touching ${query.span.label}` : ""}
              {query.words.length ? ` with “${query.text}”` : ""}
              {" · "}
              <Link href="/timesheets" className="font-bold text-ink underline underline-offset-4">
                Clear
              </Link>
            </p>
          ) : null}
          {sheets.length ? (
            <ul className="flex flex-col">
              {sheets.map((s) => (
                <li key={s.id} className="border-t border-line first:border-t-0">
                  <Link href={s.status === "SENT" ? `/timesheets/${s.id}` : `/week?w=${fromDb(s.periodStart)}`} className="lift flex items-center gap-3 py-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[15px] font-bold">{rangeOf(s)}</span>
                      <span className="text-xs text-muted-foreground">{s.sentAt && s.status === "SENT" ? `Sent ${when(s.sentAt)}` : s.status === "SENT_BACK" ? "Sent back: needs a fix" : fromDb(s.periodStart) > today() ? "Planned ahead" : "Not sent yet"}</span>
                      {searching ? <MatchLines lines={matchLines(s, query)} words={query.words} /> : null}
                    </span>
                    <StatusPill sheet={s} />
                    <span className="w-14 text-right text-[15px] font-extrabold tabular-nums">{hoursLabel(paidMin(s))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{searching ? "No timesheets match. Try a site name, a date like 17/12, or a month." : "Nothing yet. Start with this one."}</p>
          )}
        </Panel>
      </PageBody>
    </>
  )
}

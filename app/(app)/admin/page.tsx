import Link from "next/link"
import { ChevronLeft, ChevronRight, Download } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Initials } from "@/components/shell/initials"
import { StatusPill } from "@/components/status"
import { db } from "@/lib/db"
import { requirePerm } from "@/lib/dal"
import { addDays, dateShort, hoursLabel, isDateStr, periodEnd, periodRange, showHours, today } from "@/lib/hours"
import { getSettings, periodOf } from "@/lib/settings"
import { endOf, nearPeriod, overlaps, periodNoun } from "@/lib/timesheets"
import { when } from "@/lib/email-html"
import type { Prisma } from "@/generated/prisma/client"
import { readQuery } from "@/lib/search-query"
import { matches, matchLines, searchWhere, SEARCH_DAYS } from "@/lib/timesheet-search"
import { TimesheetSearch } from "@/components/timesheet-search"
import { MatchLines } from "@/components/match-lines"
import { Pick } from "@/components/ui/pick"

export const metadata = { title: "All Timesheets · Clock'd" }

const STATUSES = [
  { id: "", label: "Any status" },
  { id: "sent", label: "Sent" },
  { id: "draft", label: "Not sent" },
  { id: "back", label: "Sent back" },
  { id: "failed", label: "Email failed" },
]

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  await requirePerm("timesheets")
  const sp = await searchParams
  const pick = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "")
  const settings = await getSettings()
  const now = today()
  const thisPeriod = periodOf(settings, now)
  const q = pick("q").trim().slice(0, 120)
  const query = readQuery(q, now)
  // ?w= is any date in the period to show (by the current settings), or "all"; a search with a date looks everywhere
  const all = pick("w") === "all" || Boolean(query.span)
  const period = all ? thisPeriod : periodOf(settings, isDateStr(pick("w")) ? pick("w") : now)
  const isThis = !all && period.start === thisPeriod.start
  const noun = periodNoun(period.days)
  const person = pick("p")
  const status = pick("s")

  const where: Prisma.TimesheetWhereInput = {
    ...(!all ? nearPeriod(period) : {}),
    ...(person ? { userId: person } : {}),
    ...(status === "sent" ? { status: "SENT" } : status === "draft" ? { status: "DRAFT" } : status === "back" ? { status: "SENT_BACK" } : status === "failed" ? { emailStatus: "FAILED", status: "SENT" } : {}),
    ...searchWhere(query, { people: true }),
    // drafts with nothing in them aren't worth listing
    NOT: { status: "DRAFT", totalMin: 0 },
  }
  const [found, people] = await Promise.all([
    db.timesheet.findMany({
      where,
      orderBy: [{ periodStart: "desc" }, { sentAt: { sort: "desc", nulls: "last" } }],
      take: 300,
      include: { user: { select: { name: true } }, days: SEARCH_DAYS },
    }),
    db.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ])

  const sheets = (all ? found : found.filter((s) => overlaps(s, period))).filter((s) => !q || matches(s, query))

  // the summary: the period being looked at (or the current one, for all)
  const weekSheets = (
    await db.timesheet.findMany({ where: nearPeriod(period), select: { status: true, totalMin: true, otMin: true, periodStart: true, periodDays: true } })
  ).filter((s) => overlaps(s, period))
  const sent = weekSheets.filter((s) => s.status === "SENT")
  const failed = await db.timesheet.count({ where: { status: "SENT", emailStatus: "FAILED" } })

  const link = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ...(pick("w") === "all" ? { w: "all" } : !all && !isThis ? { w: period.start } : {}), ...(person ? { p: person } : {}), ...(status ? { s: status } : {}), ...(q ? { q } : {}), ...patch })
    for (const [k, v] of [...p]) if (!v) p.delete(k)
    return `/admin${p.size ? `?${p}` : ""}`
  }

  return (
    <>
      <PageHeader
        title="All Timesheets"
        subtitle="Every timesheet anyone has sent, newest first."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/api/export?${new URLSearchParams({ w: all ? "all" : period.start, ...(person ? { p: person } : {}) })}`} prefetch={false}>
              <Download />
              Export CSV
            </Link>
          </Button>
        }
      />
      <PageBody>
        <Hero eyebrow={`${noun} of ${periodRange(period)}`} title={`${sent.length} of ${people.length} in`} line={`${weekSheets.length - sent.length} still drafting or sent back`}>
          <Tile tone="a1" label={`Hours this ${noun.toLowerCase()}`} value={hoursLabel(sent.reduce((t, s) => t + s.totalMin, 0))} caption="From sent timesheets" />
          <Tile tone="a2" label="Overtime" value={hoursLabel(sent.reduce((t, s) => t + s.otMin, 0))} caption="From the overtime settings" />
          <Tile tone="a3" label="Emails" value={failed ? `${failed} failed` : "All sent"} caption={failed ? "Resend from the list" : "Nothing to fix"} href={failed ? link({ s: "failed", w: "all" }) : undefined} />
        </Hero>

        <Panel>
          {/* phones: search on its own row, then people, status and Filter in thirds; wider: one row */}
          <form className="grid grid-cols-3 items-center gap-2 sm:flex sm:flex-wrap" action="/admin">
            {pick("w") === "all" ? <input type="hidden" name="w" value="all" /> : !all && !isThis ? <input type="hidden" name="w" value={period.start} /> : null}
            <TimesheetSearch scope="all" defaultValue={q} placeholder="Search dates, sites, people, leave or notes" className="col-span-3 sm:flex-[1_1_260px]" />
            <Pick look="pill" name="p" defaultValue={person} aria-label="Person" className="w-full justify-center px-2 text-[13px] sm:w-auto sm:justify-between sm:pr-3 sm:pl-4 max-sm:[&>svg]:hidden" options={[{ value: "", label: "All people" }, ...people.map((p) => ({ value: p.id, label: p.name }))]} />
            <Pick look="pill" name="s" defaultValue={status} aria-label="Status" className="w-full justify-center px-2 text-[13px] sm:w-auto sm:justify-between sm:pr-3 sm:pl-4 max-sm:[&>svg]:hidden" options={STATUSES.map((s) => ({ value: s.id, label: s.label }))} />
            <Button type="submit" className="h-11 min-h-11 w-full px-4 sm:w-auto">
              Filter
            </Button>
          </form>
          {/* the period: arrows at each end, the name in the middle, across the full width */}
          <div className="flex flex-col gap-1.5">
            {!all ? (
              <div className="flex items-center gap-2">
                <Button asChild variant="outline" size="icon-sm" aria-label={`${noun} before`} className="flex-none">
                  <Link href={link({ w: addDays(period.start, -1) })}>
                    <ChevronLeft />
                  </Link>
                </Button>
                <span className="min-w-0 flex-1 truncate text-center text-sm font-bold">
                  {noun} ending {dateShort(periodEnd(period))}
                  <span className="hidden sm:inline"> {periodEnd(period).slice(0, 4)}</span>
                </span>
                <Button asChild variant="outline" size="icon-sm" aria-label={`${noun} after`} className="flex-none">
                  <Link href={link({ w: addDays(periodEnd(period), 1) })}>
                    <ChevronRight />
                  </Link>
                </Button>
              </div>
            ) : query.span ? (
              <span className="text-center text-sm font-bold">All periods touching {query.span.label}</span>
            ) : (
              <span className="text-center text-sm font-bold">All periods</span>
            )}
            {q ? (
              <span className="self-center text-[13px] text-muted-foreground">
                {sheets.length === 1 ? "1 timesheet" : `${sheets.length} timesheets`} match ·{" "}
                <Link href={link({ q: "" })} className="font-bold text-ink hover:underline">
                  Clear search
                </Link>
              </span>
            ) : null}
            {!query.span ? (
              <Link href={link({ w: all ? "" : "all" })} className="self-center text-[13px] font-bold text-muted-foreground hover:text-ink">
                {all ? `Just this ${noun.toLowerCase()}` : "Show all periods"}
              </Link>
            ) : null}
          </div>
          {/* the table sits 12px wider than the card's text so a hovered row gets a rounded highlight with room
              either side; dividers live on the cells and hide around the hovered row */}
          <div className="-mx-3 overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-[13px] [&_td]:border-t [&_td]:border-line [&_td:first-child]:pl-3 [&_td:last-child]:pr-3 [&_th:first-child]:pl-3 [&_th:last-child]:pr-3">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-2 font-bold">Person</th>
                  <th className="px-2 py-2 font-bold">Period ending</th>
                  <th className="px-2 py-2 font-bold">Jobs</th>
                  <th className="px-2 py-2 text-right font-bold">Hours</th>
                  <th className="px-2 py-2 font-bold">Sent</th>
                  <th className="py-2 pl-2 font-bold">Status</th>
                </tr>
              </thead>
              <tbody>
                {sheets.map((s) => {
                  const jobs = [...new Set(s.days.flatMap((d) => d.entries.map((e) => e.jobLabel.split(" · ")[0]).filter(Boolean)))]
                  return (
                    <tr key={s.id} className="[&:hover+tr>td]:border-transparent [&:hover>td]:border-transparent [&:hover>td]:bg-surface2 [&:hover>td:first-child]:rounded-l-xl [&:hover>td:last-child]:rounded-r-xl">
                      <td className="py-2.5 pr-2">
                        <Link href={`/admin/timesheets/${s.id}`} className="flex items-center gap-2.5 font-bold">
                          <Initials name={s.user.name} size={32} />
                          {s.user.name}
                        </Link>
                      </td>
                      <td className="px-2 py-2.5 whitespace-nowrap">{dateShort(endOf(s))}</td>
                      <td className={cn("px-2 py-2.5 text-muted-foreground", q ? "max-w-72" : "max-w-48 truncate")}>
                        {q && matchLines(s, query).length ? <MatchLines lines={matchLines(s, query)} words={query.words} max={2} /> : jobs.join(", ") || "–"}
                      </td>
                      <td className="px-2 py-2.5 text-right font-extrabold tabular-nums">
                        {showHours(s.totalMin)}
                        {s.otMin ? <span className="block text-[11px] font-semibold text-muted-foreground">{showHours(s.otMin)} OT</span> : null}
                      </td>
                      <td className={cn("px-2 py-2.5 whitespace-nowrap text-muted-foreground")}>{s.sentAt && s.status === "SENT" ? when(s.sentAt) : "Not sent"}</td>
                      <td className="py-2.5 pl-2">
                        <Link href={`/admin/timesheets/${s.id}`}>
                          <StatusPill sheet={s} />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
                {!sheets.length ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-muted-foreground">
                      {q ? "No timesheets match. Try a site name, a person, a date like 17/12, or a month." : `Nothing here${!all ? ` for this ${noun.toLowerCase()}` : ""}.`}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Panel>
      </PageBody>
    </>
  )
}

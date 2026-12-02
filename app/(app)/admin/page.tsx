import Link from "next/link"
import { ChevronLeft, ChevronRight, Download } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Initials } from "@/components/shell/initials"
import { StatusPill } from "@/components/status"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/dal"
import { addDays, dateShort, hoursLabel, isDateStr, periodEnd, periodRange, showHours, today } from "@/lib/hours"
import { getSettings, periodOf } from "@/lib/settings"
import { endOf, nearPeriod, overlaps, periodNoun } from "@/lib/timesheets"
import { when } from "@/lib/email-html"
import type { Prisma } from "@/generated/prisma/client"

export const metadata = { title: "All timesheets · Clock'd" }

const STATUSES = [
  { id: "", label: "Any status" },
  { id: "sent", label: "Sent" },
  { id: "draft", label: "Not sent" },
  { id: "back", label: "Sent back" },
  { id: "failed", label: "Email failed" },
]

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  await requireAdmin()
  const sp = await searchParams
  const pick = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "")
  const settings = await getSettings()
  const now = today()
  const thisPeriod = periodOf(settings, now)
  // ?w= is any date in the period to show (by the current settings), or "all"
  const all = pick("w") === "all"
  const period = all ? thisPeriod : periodOf(settings, isDateStr(pick("w")) ? pick("w") : now)
  const isThis = !all && period.start === thisPeriod.start
  const noun = periodNoun(period.days)
  const person = pick("p")
  const status = pick("s")
  const q = pick("q").slice(0, 80)

  const where: Prisma.TimesheetWhereInput = {
    ...(!all ? nearPeriod(period) : {}),
    ...(person ? { userId: person } : {}),
    ...(status === "sent" ? { status: "SENT" } : status === "draft" ? { status: "DRAFT" } : status === "back" ? { status: "SENT_BACK" } : status === "failed" ? { emailStatus: "FAILED", status: "SENT" } : {}),
    ...(q
      ? {
          OR: [
            { user: { name: { contains: q, mode: "insensitive" } } },
            { days: { some: { entries: { some: { jobLabel: { contains: q, mode: "insensitive" } } } } } },
          ],
        }
      : {}),
    // drafts with nothing in them aren't worth listing
    NOT: { status: "DRAFT", totalMin: 0 },
  }
  const [found, people] = await Promise.all([
    db.timesheet.findMany({
      where,
      orderBy: [{ periodStart: "desc" }, { sentAt: { sort: "desc", nulls: "last" } }],
      take: 300,
      include: { user: { select: { name: true } }, days: { select: { entries: { select: { jobLabel: true } } } } },
    }),
    db.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ])

  const sheets = all ? found : found.filter((s) => overlaps(s, period))

  // the summary: the period being looked at (or the current one, for all)
  const weekSheets = (
    await db.timesheet.findMany({ where: nearPeriod(period), select: { status: true, totalMin: true, otMin: true, periodStart: true, periodDays: true } })
  ).filter((s) => overlaps(s, period))
  const sent = weekSheets.filter((s) => s.status === "SENT")
  const failed = await db.timesheet.count({ where: { status: "SENT", emailStatus: "FAILED" } })

  const link = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ...(all ? { w: "all" } : !isThis ? { w: period.start } : {}), ...(person ? { p: person } : {}), ...(status ? { s: status } : {}), ...(q ? { q } : {}), ...patch })
    for (const [k, v] of [...p]) if (!v) p.delete(k)
    return `/admin${p.size ? `?${p}` : ""}`
  }

  return (
    <>
      <PageHeader
        title="All timesheets"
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
          <form className="flex flex-wrap items-center gap-2" action="/admin">
            {all ? <input type="hidden" name="w" value="all" /> : !isThis ? <input type="hidden" name="w" value={period.start} /> : null}
            <input
              name="q"
              defaultValue={q}
              placeholder="Search person or job"
              aria-label="Search person or job"
              className="h-11 min-w-0 flex-[1_1_200px] rounded-md bg-surface2 px-3.5 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-sel-soft"
            />
            <select name="p" defaultValue={person} aria-label="Person" className="h-11 rounded-full border border-outline bg-surface px-3 text-[13px] font-bold">
              <option value="">All people</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select name="s" defaultValue={status} aria-label="Status" className="h-11 rounded-full border border-outline bg-surface px-3 text-[13px] font-bold">
              {STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <Button type="submit" size="sm">
              Filter
            </Button>
          </form>
          <div className="flex flex-wrap items-center gap-2">
            {!all ? (
              <>
                <Button asChild variant="outline" size="icon-sm" aria-label={`${noun} before`}>
                  <Link href={link({ w: addDays(period.start, -1) })}>
                    <ChevronLeft />
                  </Link>
                </Button>
                <span className="text-sm font-bold">
                  {noun} ending {dateShort(periodEnd(period), true)}
                </span>
                <Button asChild variant="outline" size="icon-sm" aria-label={`${noun} after`}>
                  <Link href={link({ w: addDays(periodEnd(period), 1) })}>
                    <ChevronRight />
                  </Link>
                </Button>
              </>
            ) : (
              <span className="text-sm font-bold">All periods</span>
            )}
            <Link href={link({ w: all ? "" : "all" })} className="ml-1 text-[13px] font-bold text-muted-foreground hover:text-ink">
              {all ? `Just this ${noun.toLowerCase()}` : "All periods"}
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[13px]">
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
                    <tr key={s.id} className="border-t border-line hover:bg-surface2">
                      <td className="py-2.5 pr-2">
                        <Link href={`/admin/timesheets/${s.id}`} className="flex items-center gap-2.5 font-bold">
                          <Initials name={s.user.name} size={32} />
                          {s.user.name}
                        </Link>
                      </td>
                      <td className="px-2 py-2.5 whitespace-nowrap">{dateShort(endOf(s))}</td>
                      <td className="max-w-48 truncate px-2 py-2.5 text-muted-foreground">{jobs.join(", ") || "–"}</td>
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
                  <tr className="border-t border-line">
                    <td colSpan={6} className="py-4 text-muted-foreground">
                      Nothing here{!all ? ` for this ${noun.toLowerCase()}` : ""}.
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

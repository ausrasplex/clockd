import Link from "next/link"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { StatusPill } from "@/components/status"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/dal"
import { fromDb, hoursLabel, toDb, today } from "@/lib/hours"
import { rangeOf } from "@/lib/timesheets"
import { when } from "@/lib/email-html"

export const metadata = { title: "Timesheets · Clock'd" }

export default async function MyTimesheetsPage() {
  const me = await requireUser()
  const sheets = await db.timesheet.findMany({
    where: { userId: me.id, OR: [{ status: { not: "DRAFT" } }, { totalMin: { gt: 0 } }] },
    orderBy: { periodStart: "desc" },
    take: 200,
  })
  // the financial year so far (1 July to today), from timesheets that have gone to payroll
  const now = today()
  const fyStartYear = Number(now.slice(5, 7)) >= 7 ? Number(now.slice(0, 4)) : Number(now.slice(0, 4)) - 1
  const fyStart = `${fyStartYear}-07-01`
  const fy = await db.timesheet.aggregate({
    where: { userId: me.id, status: "SENT", periodStart: { gte: toDb(fyStart) } },
    _sum: { normalMin: true, otMin: true, ot15Min: true, ot2Min: true, leaveMin: true },
    _count: true,
  })
  const normal = fy._sum.normalMin ?? 0
  const ot = fy._sum.otMin ?? 0
  const leave = fy._sum.leaveMin ?? 0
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
          <Tile tone="a3" label="Leave" value={hoursLabel(leave)} />
        </Hero>
        <Panel>
          {sheets.length ? (
            <ul className="flex flex-col">
              {sheets.map((s) => (
                <li key={s.id} className="border-t border-line first:border-t-0">
                  <Link href={s.status === "SENT" ? `/timesheets/${s.id}` : `/week?w=${fromDb(s.periodStart)}`} className="lift flex items-center gap-3 py-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[15px] font-bold">{rangeOf(s)}</span>
                      <span className="text-xs text-muted-foreground">{s.sentAt && s.status === "SENT" ? `Sent ${when(s.sentAt)}` : s.status === "SENT_BACK" ? "Sent back: needs a fix" : fromDb(s.periodStart) > today() ? "Planned ahead" : "Not sent yet"}</span>
                    </span>
                    <StatusPill sheet={s} />
                    <span className="w-14 text-right text-[15px] font-extrabold tabular-nums">{hoursLabel(s.totalMin)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing yet. Start with this one.</p>
          )}
        </Panel>
      </PageBody>
    </>
  )
}

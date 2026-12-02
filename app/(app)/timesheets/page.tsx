import Link from "next/link"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { StatusPill } from "@/components/status"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/dal"
import { fromDb, hoursLabel, weekRange } from "@/lib/hours"
import { when } from "@/lib/email-html"

export const metadata = { title: "My timesheets · Clock'd" }

export default async function MyTimesheetsPage() {
  const me = await requireUser()
  const sheets = await db.timesheet.findMany({
    where: { userId: me.id, OR: [{ status: { not: "DRAFT" } }, { totalMin: { gt: 0 } }] },
    orderBy: { weekStart: "desc" },
    take: 200,
  })
  return (
    <>
      <PageHeader title="My timesheets" subtitle="Every week you've started or sent, newest first." />
      <PageBody>
        <Panel>
          {sheets.length ? (
            <ul className="flex flex-col">
              {sheets.map((s) => (
                <li key={s.id} className="border-t border-line first:border-t-0">
                  <Link href={s.status === "SENT" ? `/timesheets/${s.id}` : `/week?w=${fromDb(s.weekStart)}`} className="lift flex items-center gap-3 py-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[15px] font-bold">{weekRange(fromDb(s.weekStart))}</span>
                      <span className="text-xs text-muted-foreground">{s.sentAt && s.status === "SENT" ? `Sent ${when(s.sentAt)}` : s.status === "SENT_BACK" ? "Sent back: needs a fix" : "Not sent yet"}</span>
                    </span>
                    <StatusPill sheet={s} />
                    <span className="w-14 text-right text-[15px] font-extrabold tabular-nums">{hoursLabel(s.totalMin)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing yet. Start with this week.</p>
          )}
        </Panel>
      </PageBody>
    </>
  )
}

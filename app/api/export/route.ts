import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { fromDb, isDateStr, periodEnd, showHours } from "@/lib/hours"
import { getSettings, periodOf } from "@/lib/settings"
import { endOf, nearPeriod, overlaps } from "@/lib/timesheets"

const cell = (v: string | number) => {
  const s = String(v)
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Admins: sent timesheets as CSV, one line per person per period (those in the period around ?w=, or all). */
export async function GET(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  const me = session ? await db.user.findUnique({ where: { id: session.user.id }, select: { role: true, active: true } }) : null
  if (!me?.active || me.role !== "ADMIN") return new Response("Admins only", { status: 403 })
  const url = new URL(req.url)
  const w = url.searchParams.get("w") ?? ""
  const p = url.searchParams.get("p") ?? ""
  const period = isDateStr(w) ? periodOf(await getSettings(), w) : null
  const found = await db.timesheet.findMany({
    where: { status: "SENT", ...(period ? nearPeriod(period) : {}), ...(p ? { userId: p } : {}) },
    orderBy: [{ periodStart: "desc" }, { user: { name: "asc" } }],
    include: { user: { select: { name: true, email: true } } },
  })
  const sheets = period ? found.filter((s) => overlaps(s, period)) : found
  const lines = [["Person", "Email", "Period start", "Period ending", "Days", "Normal hours", "Overtime hours", "Total hours", "Sent", "Amended", "Email"]]
  for (const s of sheets) {
    lines.push([
      s.user.name,
      s.user.email,
      fromDb(s.periodStart),
      endOf(s),
      String(s.periodDays),
      showHours(s.normalMin),
      showHours(s.otMin),
      showHours(s.totalMin),
      s.sentAt?.toISOString() ?? "",
      s.amendedAt?.toISOString() ?? "",
      s.emailStatus ?? "",
    ])
  }
  const name = period ? `timesheets-${periodEnd(period)}.csv` : "timesheets.csv"
  return new Response(lines.map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "private, no-store" },
  })
}

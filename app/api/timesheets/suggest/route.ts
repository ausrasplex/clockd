import { db } from "@/lib/db"
import { apiUser } from "@/lib/admin-api"
import { can } from "@/lib/access"
import { addDays, fromDb, today, toDb } from "@/lib/hours"
import { readQuery, spanTouches } from "@/lib/search-query"

// Suggestions for the timesheet search bar as it's typed: the date it read, and the sites/jobs, people, leave,
// public holidays and notes that match the words. ?scope=all searches everyone's (for people who can see all
// timesheets); otherwise only the person's own.

export type Suggestion = { kind: "date" | "job" | "person" | "leave" | "holiday" | "notes"; label: string; detail: string; q: string }
export type SuggestGroup = { title: string; items: Suggestion[] }

const ci = (v: string) => ({ contains: v, mode: "insensitive" as const })
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`

export async function GET(req: Request) {
  const me = await apiUser()
  if (!me) return Response.json({ groups: [] }, { status: 401 })
  const url = new URL(req.url)
  const all = url.searchParams.get("scope") === "all" && can(me, "timesheets")
  const q = readQuery(url.searchParams.get("q") ?? "", today())
  // drafts with nothing in them aren't listed anywhere, so they aren't counted
  const sheets = { ...(all ? {} : { userId: me.id }), NOT: { status: "DRAFT" as const, totalMin: 0 } }
  const days = { timesheet: sheets }
  // a suggestion keeps the date that was typed alongside it
  const withDate = (s: string) => (q.spanText ? `${s} ${q.spanText}` : s)
  // a name picked from the list is searched as a whole phrase
  const phrase = (s: string) => withDate(`"${s}"`)
  const groups: SuggestGroup[] = []

  if (q.span) {
    const span = q.span
    const near = await db.timesheet.findMany({
      where: { ...sheets, periodStart: { gte: toDb(addDays(span.from, -13)), lte: toDb(span.to) } },
      select: { periodStart: true, periodDays: true },
    })
    const n = near.filter((s) => spanTouches(fromDb(s.periodStart), s.periodDays, span)).length
    groups.push({ title: "Dates", items: [{ kind: "date", label: span.label, detail: plural(n, "timesheet"), q: q.spanText }] })
  }

  const text = q.text
  if (text.length >= 2) {
    const [jobs, people, leave, holidays, notes] = await Promise.all([
      db.entry.groupBy({ by: ["jobLabel"], where: { jobLabel: ci(text), day: days }, _count: { _all: true }, orderBy: { _count: { jobLabel: "desc" } }, take: 6 }),
      all ? db.user.findMany({ where: { name: ci(text) }, orderBy: { name: "asc" }, take: 5, select: { name: true, _count: { select: { timesheets: { where: sheets } } } } }) : [],
      db.day.groupBy({ by: ["leaveTypeId"], where: { leaveMin: { gt: 0 }, leaveType: { name: ci(text) }, ...days }, _count: { _all: true }, orderBy: { _count: { leaveTypeId: "desc" } }, take: 4 }),
      db.day.groupBy({ by: ["holidayName"], where: { holidayName: ci(text), ...days }, _count: { _all: true }, orderBy: { _count: { holidayName: "desc" } }, take: 4 }),
      db.day.count({ where: { notes: ci(text), ...days } }),
    ])
    const leaveNames = leave.length ? await db.leaveType.findMany({ where: { id: { in: leave.map((l) => l.leaveTypeId!).filter(Boolean) } }, select: { id: true, name: true } }) : []
    const add = (title: string, items: Suggestion[]) => items.length && groups.push({ title, items })
    add(
      "Sites & jobs",
      jobs.filter((j) => j.jobLabel).map((j) => ({ kind: "job", label: j.jobLabel, detail: plural(j._count._all, "day"), q: phrase(j.jobLabel) }))
    )
    add(
      "People",
      people.map((p) => ({ kind: "person", label: p.name, detail: plural(p._count.timesheets, "timesheet"), q: phrase(p.name) }))
    )
    add(
      "Leave",
      leave.flatMap((l) => {
        const name = leaveNames.find((t) => t.id === l.leaveTypeId)?.name
        return name ? [{ kind: "leave" as const, label: name, detail: plural(l._count._all, "day"), q: phrase(name) }] : []
      })
    )
    add(
      "Public holidays",
      holidays.map((h) => ({ kind: "holiday", label: h.holidayName, detail: plural(h._count._all, "day"), q: phrase(h.holidayName) }))
    )
    if (notes) add("Notes", [{ kind: "notes", label: `Notes mentioning “${text}”`, detail: plural(notes, "day"), q: withDate(text) }])
  }
  return Response.json({ groups })
}

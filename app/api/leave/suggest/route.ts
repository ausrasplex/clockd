import { db } from "@/lib/db"
import { apiCan } from "@/lib/admin-api"
import { toDb, today } from "@/lib/hours"
import { readQuery } from "@/lib/search-query"
import { plural, type SuggestGroup, type Suggestion } from "@/lib/search-suggest"

// Suggestions for the All Leave search bar: the date it read (requests that touch it), and the people, leave types
// and notes that match the words.

const ci = (v: string) => ({ contains: v, mode: "insensitive" as const })

export async function GET(req: Request) {
  if (!(await apiCan("leave"))) return Response.json({ groups: [] }, { status: 403 })
  const q = readQuery(new URL(req.url).searchParams.get("q") ?? "", today(), "near")
  const phrase = (s: string) => (q.spanText ? `"${s}" ${q.spanText}` : `"${s}"`)
  const groups: SuggestGroup[] = []
  const add = (title: string, items: Suggestion[]) => items.length && groups.push({ title, items })

  if (q.span) {
    const n = await db.leaveRequest.count({ where: { fromDate: { lte: toDb(q.span.to) }, toDate: { gte: toDb(q.span.from) } } })
    add("Dates", [{ kind: "date", label: q.span.label, detail: plural(n, "request"), q: q.spanText }])
  }
  const text = q.text
  if (text.length >= 2) {
    const [people, types, notes] = await Promise.all([
      db.user.findMany({ where: { name: ci(text), leave: { some: {} } }, orderBy: { name: "asc" }, take: 5, select: { name: true, _count: { select: { leave: true } } } }),
      db.leaveType.findMany({ where: { name: ci(text) }, orderBy: { position: "asc" }, take: 5, select: { name: true, _count: { select: { requests: true } } } }),
      db.leaveRequest.count({ where: { OR: [{ note: ci(text) }, { decisionNote: ci(text) }] } }),
    ])
    add("People", people.map((p) => ({ kind: "person", label: p.name, detail: plural(p._count.leave, "request"), q: phrase(p.name) })))
    add("Leave types", types.map((t) => ({ kind: "leave", label: t.name, detail: plural(t._count.requests, "request"), q: phrase(t.name) })))
    if (notes) add("Notes", [{ kind: "notes", label: `Notes mentioning “${text}”`, detail: plural(notes, "request"), q: phrase(text) }])
  }
  return Response.json({ groups })
}

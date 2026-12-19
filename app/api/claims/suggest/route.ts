import { db } from "@/lib/db"
import { apiCan } from "@/lib/admin-api"
import { toDb, today } from "@/lib/hours"
import { readQuery } from "@/lib/search-query"
import { plural, type SuggestGroup, type Suggestion } from "@/lib/search-suggest"

// Suggestions for the All Claims search bar: the date it read, and the stores, sites/jobs, categories and people
// that match the words. Only sent claims (sent, sent back, paid) count; a claim still being filled isn't listed there.

const ci = (v: string) => ({ contains: v, mode: "insensitive" as const })

export async function GET(req: Request) {
  if (!(await apiCan("claims"))) return Response.json({ groups: [] }, { status: 403 })
  const q = readQuery(new URL(req.url).searchParams.get("q") ?? "", today())
  const claim = { status: { in: ["SENT", "SENT_BACK", "PAID"] as ("SENT" | "SENT_BACK" | "PAID")[] } }
  const phrase = (s: string) => (q.spanText ? `"${s}" ${q.spanText}` : `"${s}"`)
  const groups: SuggestGroup[] = []
  const add = (title: string, items: Suggestion[]) => items.length && groups.push({ title, items })

  if (q.span) {
    const n = await db.claim.count({ where: { ...claim, receipts: { some: { date: { gte: toDb(q.span.from), lte: toDb(q.span.to) } } } } })
    add("Dates", [{ kind: "date", label: q.span.label, detail: plural(n, "claim"), q: q.spanText }])
  }
  const text = q.text
  if (text.length >= 2) {
    const receipts = { claim }
    const [stores, jobs, cats, people] = await Promise.all([
      db.receipt.groupBy({ by: ["store"], where: { store: ci(text), ...receipts }, _count: { _all: true }, orderBy: { _count: { store: "desc" } }, take: 5 }),
      db.receipt.groupBy({ by: ["jobLabel"], where: { jobLabel: ci(text), ...receipts }, _count: { _all: true }, orderBy: { _count: { jobLabel: "desc" } }, take: 5 }),
      db.receipt.groupBy({ by: ["category"], where: { category: ci(text), ...receipts }, _count: { _all: true }, orderBy: { _count: { category: "desc" } }, take: 4 }),
      db.user.findMany({ where: { name: ci(text), claims: { some: claim } }, orderBy: { name: "asc" }, take: 5, select: { name: true, _count: { select: { claims: { where: claim } } } } }),
    ])
    add("Stores", stores.filter((s) => s.store).map((s) => ({ kind: "store", label: s.store, detail: plural(s._count._all, "receipt"), q: phrase(s.store) })))
    add("Sites & jobs", jobs.filter((j) => j.jobLabel).map((j) => ({ kind: "job", label: j.jobLabel, detail: plural(j._count._all, "receipt"), q: phrase(j.jobLabel) })))
    add("Categories", cats.filter((c) => c.category).map((c) => ({ kind: "category", label: c.category, detail: plural(c._count._all, "receipt"), q: phrase(c.category) })))
    add("People", people.map((p) => ({ kind: "person", label: p.name, detail: plural(p._count.claims, "claim"), q: phrase(p.name) })))
  }
  return Response.json({ groups })
}

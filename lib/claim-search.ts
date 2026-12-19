import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import { dateShort, dayShort, fromDb, toDb } from "@/lib/hours"
import { showMoney } from "@/lib/money"
import { allWordsIn, anyWordIn, type Query } from "@/lib/search-query"
import type { MatchLine } from "@/lib/timesheet-search"

// Searching claims (All Claims): receipts by store, site/job, category, note and date, plus the person, the claim's
// reference (CL-1A2B) and paid reference. Like lib/timesheet-search: a database filter, an exact check, and lines
// showing why each matched.

export const SEARCH_RECEIPTS = {
  orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  select: { date: true, store: true, category: true, jobLabel: true, note: true, totalCents: true },
} satisfies Prisma.Claim$receiptsArgs

type SearchReceipt = Prisma.ReceiptGetPayload<{ select: (typeof SEARCH_RECEIPTS)["select"] }>
type Claim = { id: string; paidRef: string | null; user: { name: string }; receipts: SearchReceipt[] }

const ci = (v: string) => ({ contains: v, mode: "insensitive" as const })
const ref = (id: string) => `CL-${id.slice(-4).toUpperCase()}`
const textsOf = (r: SearchReceipt) => [r.store, r.category, r.jobLabel, r.note].filter(Boolean)

/** Each word somewhere in the claim; with a date, a receipt dated in it. */
export function claimSearchWhere(q: Query): Prisma.ClaimWhereInput {
  const and: Prisma.ClaimWhereInput[] = q.words.map((w) => ({
    OR: [
      { user: { name: ci(w) } },
      { paidRef: ci(w) },
      // CL-1A2B: the end of the id
      ...(/^cl-?[a-z0-9]{2,4}$/i.test(w) ? [{ id: { endsWith: w.replace(/^cl-?/i, "").toLowerCase() } }] : []),
      { receipts: { some: { OR: [{ store: ci(w) }, { category: ci(w) }, { jobLabel: ci(w) }, { note: ci(w) }] } } },
    ],
  }))
  if (q.span) and.push({ receipts: { some: { date: { gte: toDb(q.span.from), lte: toDb(q.span.to) } } } })
  return and.length ? { AND: and } : {}
}

const inSpan = (r: SearchReceipt, q: Query) => !q.span || (fromDb(r.date) >= q.span.from && fromDb(r.date) <= q.span.to)

/** The exact check: with a date, the words must be on receipts in it (the person and references count anywhere). */
export function claimMatches(c: Claim, q: Query) {
  const rs = c.receipts.filter((r) => inSpan(r, q))
  if (q.span && !rs.length) return false
  return allWordsIn([...rs.flatMap(textsOf), c.user.name, c.paidRef ?? "", ref(c.id)], q.words)
}

/** Why it matched, a line per receipt: "Thu 17 Dec · Royal Melbourne Hospital · Parking · $26.00". */
export function claimMatchLines(c: Claim, q: Query): MatchLine[] {
  if (!q.span && !q.words.length) return []
  return c.receipts
    .filter((r) => inSpan(r, q) && (!q.words.length || textsOf(r).some((t) => anyWordIn(t, q.words))))
    .map((r, i) => {
      const date = fromDb(r.date)
      return { date: `${date}-${i}`, day: `${dayShort(date)} ${dateShort(date).split(" ")[1]}`, items: [...textsOf(r).filter((t) => t !== r.note || anyWordIn(t, q.words)), showMoney(r.totalCents)] }
    })
}

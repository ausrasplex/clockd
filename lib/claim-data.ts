import "server-only"
import { db } from "@/lib/db"
import { fromDb } from "@/lib/hours"

/** A claim with everything the email, PDF, CSV and pages show. */
export function loadClaim(id: string) {
  return db.claim.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true } },
      receipts: { orderBy: [{ date: "asc" }, { createdAt: "asc" }], include: { card: { select: { name: true, last4: true } } } },
    },
  })
}
export type FullClaim = NonNullable<Awaited<ReturnType<typeof loadClaim>>>
export type ClaimReceipt = FullClaim["receipts"][number]

export const paidLabel = (r: Pick<ClaimReceipt, "paidWith" | "card">) =>
  r.paidWith === "CASH" ? "Cash" : r.paidWith === "PERSONAL_CARD" ? "Personal Card" : r.card ? `${r.card.name} ${r.card.last4}` : "Business Card"

export const dateOf = (r: Pick<ClaimReceipt, "date">) => fromDb(r.date)

/** "1 – 2 Dec 2026", the span of a claim's receipt dates. */
export function claimSpan(c: FullClaim) {
  if (!c.receipts.length) return "No receipts"
  const fmt = (d: string, y: boolean) => new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`))
  const a = dateOf(c.receipts[0])
  const b = dateOf(c.receipts[c.receipts.length - 1])
  return a === b ? fmt(a, true) : `${fmt(a, a.slice(0, 4) !== b.slice(0, 4))} – ${fmt(b, true)}`
}

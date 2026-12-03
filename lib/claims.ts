import "server-only"
import { randomBytes } from "node:crypto"
import { db } from "@/lib/db"

/**
 * Someone's current claim: one sent back for changes first, else their draft (made when needed).
 * New receipts go here; Send sends it.
 */
export async function currentClaim(userId: string) {
  const open = await db.claim.findFirst({ where: { userId, status: { in: ["SENT_BACK", "DRAFT"] } }, orderBy: [{ status: "desc" }, { createdAt: "asc" }] })
  return open ?? db.claim.create({ data: { userId } })
}

/** Adds up a claim's receipts: what's owed (cash, personal card), on business cards, GST and the total. */
export async function retotalClaim(claimId: string) {
  const rs = await db.receipt.findMany({ where: { claimId }, select: { totalCents: true, gstCents: true, paidWith: true } })
  const sum = (f: (r: (typeof rs)[number]) => number) => rs.reduce((a, r) => a + f(r), 0)
  return db.claim.update({
    where: { id: claimId },
    data: {
      totalCents: sum((r) => r.totalCents),
      gstCents: sum((r) => r.gstCents),
      owedCents: sum((r) => (r.paidWith === "BUSINESS_CARD" ? 0 : r.totalCents)),
      cardCents: sum((r) => (r.paidWith === "BUSINESS_CARD" ? r.totalCents : 0)),
    },
  })
}

export const claimRef = (id: string) => `CL-${id.slice(-4).toUpperCase()}`

/** A fresh private link for accounts, good for `days` days. */
export async function newClaimLink(claimId: string, days: number) {
  return db.claim.update({
    where: { id: claimId },
    data: { linkToken: randomBytes(24).toString("base64url"), linkExpires: new Date(Date.now() + Math.max(1, days) * 86400_000) },
  })
}

/** The claim behind a private link, if the link is still good. */
export async function claimByLink(token: string) {
  if (!/^[\w-]{20,64}$/.test(token)) return null
  const c = await db.claim.findUnique({
    where: { linkToken: token },
    include: { user: { select: { name: true, email: true } }, receipts: { orderBy: [{ date: "asc" }, { createdAt: "asc" }], include: { card: true } } },
  })
  if (!c || !c.linkExpires || c.linkExpires < new Date()) return null
  return c
}

/** "01-Hardware-House.jpg": numbered in claim order, so the ZIP and attachments sort the same way. */
export function downloadName(n: number, store: string, ext: string) {
  const base = store.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "Receipt"
  return `${String(n).padStart(2, "0")}-${base}.${ext}`
}

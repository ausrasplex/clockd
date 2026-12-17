"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { requirePerm } from "@/lib/dal"
import { addresses, isEmail } from "@/lib/mail"
import { parseMoney } from "@/lib/money"
import { titleCase } from "@/lib/names"
import { newClaimLink } from "@/lib/claims"
import { getSettings } from "@/lib/settings"
import { emailClaim, notifyClaimOwner } from "@/lib/claim-send"
import type { AdminState } from "../actions"

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim()
const on = (f: FormData, k: string) => f.get(k) === "on"
const done = (id?: string) => {
  revalidatePath("/admin/claims")
  if (id) revalidatePath(`/admin/claims/${id}`)
  revalidatePath("/receipts")
}

// ---------- a claim ----------

export async function sendBackClaim(id: string, _: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("claims", "manage")
  const why = str(f, "why").slice(0, 300)
  if (!why) return { error: "Say what needs changing; they'll see it." }
  const c = await db.claim.findUnique({ where: { id } })
  if (!c || c.status !== "SENT") return { error: "Only sent, unpaid claims can be sent back." }
  await db.claim.update({ where: { id }, data: { status: "SENT_BACK", sentBackAt: new Date(), sentBackWhy: why } })
  await notifyClaimOwner(id, "back")
  done(id)
  return { ok: "Sent back. They've been emailed what to fix." }
}

export async function markPaid(id: string, _: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("claims", "manage")
  const date = str(f, "paidAt")
  const amount = parseMoney(str(f, "paidAmount"))
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Add the date it was paid." }
  if (amount === null || amount < 0) return { error: "Add the amount paid, like 110.40." }
  const c = await db.claim.findUnique({ where: { id } })
  if (!c || (c.status !== "SENT" && c.status !== "PAID")) return { error: "Only sent claims can be marked paid." }
  await db.claim.update({ where: { id }, data: { status: "PAID", paidAt: new Date(`${date}T00:00:00Z`), paidCents: amount, paidRef: str(f, "paidRef").slice(0, 100) || null } })
  if (on(f, "tell")) await notifyClaimOwner(id, "paid")
  done(id)
  return { ok: "Marked paid." }
}

export async function unmarkPaid(id: string): Promise<AdminState> {
  await requirePerm("claims", "manage")
  await db.claim.update({ where: { id }, data: { status: "SENT", paidAt: null, paidCents: null, paidRef: null } })
  done(id)
  return { ok: "Back to not paid." }
}

export async function resendClaim(id: string): Promise<AdminState> {
  await requirePerm("claims", "manage")
  const res = await emailClaim(id, "resend")
  done(id)
  return res.ok ? { ok: "Emailed again." } : { error: `The email didn't go: ${res.error}` }
}

export async function renewLink(id: string): Promise<AdminState> {
  await requirePerm("claims", "manage")
  await newClaimLink(id, (await getSettings()).linkDays)
  done(id)
  return { ok: "New link made. The old one stopped working." }
}

export async function cancelLink(id: string): Promise<AdminState> {
  await requirePerm("claims", "manage")
  await db.claim.update({ where: { id }, data: { linkToken: null, linkExpires: null } })
  done(id)
  return { ok: "Link cancelled." }
}

// ---------- settings ----------

export async function saveReceiptSettings(_: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("settings")
  const to = addresses(str(f, "claimsTo"))
  const cc = addresses(str(f, "claimsCc"))
  if ([...to, ...cc].some((a) => !isEmail(a))) return { error: "One of the addresses doesn't look right." }
  const limit = Number(str(f, "attachLimitMb"))
  const days = Number(str(f, "linkDays"))
  if (!Number.isInteger(limit) || limit < 0 || limit > 50) return { error: "Attach up to: a number of MB from 0 to 50." }
  if (!Number.isInteger(days) || days < 1 || days > 365) return { error: "Links work for: 1 to 365 days." }
  const categories = [...new Set(str(f, "categories").split(/[\n,]/).map((c) => titleCase(c).slice(0, 40)).filter(Boolean))].slice(0, 30)
  await db.settings.update({
    where: { id: 1 },
    data: { receiptsOn: on(f, "receiptsOn"), claimsTo: to.join(", "), claimsCc: cc.join(", "), attachLimitMb: limit, linkDays: days, readReceipts: on(f, "readReceipts"), receiptCategories: categories },
  })
  revalidatePath("/", "layout")
  return { ok: "Saved." }
}

export async function addCard(_: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("settings")
  const name = titleCase(str(f, "name")).slice(0, 60)
  const last4 = str(f, "last4").replace(/\D/g, "")
  if (!name) return { error: "Give the card a name, like Fuel Card." }
  if (last4.length !== 4) return { error: "Add the card's last 4 digits (only those are kept)." }
  const holderId = str(f, "holderId") || null
  await db.businessCard.create({ data: { name, last4, holderId } })
  revalidatePath("/admin/settings")
  return { ok: "Card added." }
}

export async function setCardHidden(id: string, hidden: boolean): Promise<AdminState> {
  await requirePerm("settings")
  await db.businessCard.update({ where: { id }, data: { hidden } })
  revalidatePath("/admin/settings")
  return { ok: hidden ? "Hidden. Past receipts keep it." : "Showing again." }
}

export async function deleteCard(id: string): Promise<AdminState> {
  await requirePerm("settings")
  if (await db.receipt.count({ where: { cardId: id } })) return { error: "Receipts use this card, so it's kept. Hide it instead." }
  await db.businessCard.delete({ where: { id } })
  revalidatePath("/admin/settings")
  return { ok: "Card removed." }
}

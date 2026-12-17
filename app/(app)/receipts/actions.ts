"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { db } from "@/lib/db"
import { can, requireUser, type Me } from "@/lib/dal"
import { getSettings } from "@/lib/settings"
import { currentClaim, retotalClaim } from "@/lib/claims"
import { findUpload, removeReceiptFile, settleUpload } from "@/lib/receipts/files"
import { parseMoney } from "@/lib/money"
import { jobLabelOf, titleCase } from "@/lib/names"
import { jobForLabel } from "@/lib/sites"
import { emailClaim } from "@/lib/claim-send"

export type ReceiptState = { error?: string; ok?: string } | undefined

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim()
const PAID = ["CASH", "PERSONAL_CARD", "BUSINESS_CARD"] as const

/** A receipt someone may change: their own while the claim is open, or any receipt for someone who manages claims. */
async function editable(id: string, me: Me) {
  const r = await db.receipt.findUnique({ where: { id }, include: { claim: { select: { id: true, userId: true, status: true } } } })
  if (!r) return null
  if (can(me, "claims", "manage")) return r
  return r.claim.userId === me.id && (r.claim.status === "DRAFT" || r.claim.status === "SENT_BACK") ? r : null
}

/** Adds a receipt to their current claim, or changes one. */
export async function saveReceipt(receiptId: string | null, _: ReceiptState, f: FormData): Promise<ReceiptState> {
  const me = await requireUser()
  const s = await getSettings()
  if (!s.receiptsOn) return { error: "Receipts are switched off." }

  const store = titleCase(str(f, "store")).slice(0, 120)
  const date = str(f, "date")
  const total = parseMoney(str(f, "total"))
  const gstIn = str(f, "gst")
  const gst = gstIn ? parseMoney(gstIn) : 0
  const paidWith = PAID.find((p) => p === str(f, "paidWith"))
  if (!store) return { error: "Add the store or business name." }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Add the date on the receipt." }
  if (total === null || total <= 0) return { error: "Add the receipt's total, like 86.40." }
  if (gst === null || gst < 0 || gst > total) return { error: "The GST should be an amount less than the total (usually total ÷ 11), or blank." }
  if (!paidWith) return { error: "Choose how it was paid." }

  let cardId: string | null = null
  if (paidWith === "BUSINESS_CARD") {
    const cards = await db.businessCard.findMany({ where: { hidden: false, OR: [{ holderId: null }, { holderId: me.id }] }, select: { id: true } })
    cardId = str(f, "cardId") || null
    if (cards.length && !cards.some((c) => c.id === cardId)) return { error: "Choose which business card." }
  }
  const jobText = str(f, "job")
  const job = jobText ? await jobForLabel(jobText) : null
  const category = s.receiptCategories.includes(str(f, "category")) ? str(f, "category") : ""
  const abn = str(f, "abn").replace(/\D/g, "").slice(0, 11)
  const readFields = str(f, "readFields")
    .split(",")
    .filter((k) => ["store", "date", "total", "gst", "abn"].includes(k))

  const data = {
    store,
    date: new Date(`${date}T00:00:00Z`),
    totalCents: total,
    gstCents: gst,
    abn,
    category,
    paidWith,
    cardId,
    jobId: job?.id ?? null,
    jobLabel: job ? jobLabelOf(job) : "",
    note: str(f, "note").slice(0, 300),
    readFields,
  }

  const uploadId = str(f, "upload")
  const up = uploadId ? await findUpload(uploadId) : null
  if (uploadId && !up) return { error: "The photo expired. Add it again." }

  let claimId: string
  if (receiptId) {
    const r = await editable(receiptId, me)
    if (!r) return { error: "That receipt can't be changed now." }
    claimId = r.claimId
    const file = up ? await settleUpload(up, claimId, `${r.id}-${Date.now().toString(36)}`) : undefined
    await db.receipt.update({ where: { id: r.id }, data: { ...data, ...(file && up ? { file, mime: up.mime, size: up.size, fileName: file.split("/").pop()! } : {}) } })
    if (file) await removeReceiptFile(r.file)
  } else {
    if (!up) return { error: "Add a photo or PDF of the receipt." }
    const claim = await currentClaim(me.id)
    claimId = claim.id
    const r = await db.receipt.create({ data: { ...data, claimId, file: "", fileName: "", mime: up.mime, size: up.size } })
    const file = await settleUpload(up, claimId, r.id)
    await db.receipt.update({ where: { id: r.id }, data: { file, fileName: file.split("/").pop()! } })
  }
  await retotalClaim(claimId)
  revalidatePath("/receipts")
  redirect(can(me, "claims", "manage") && f.get("back") === "admin" ? `/admin/claims/${claimId}` : "/receipts")
}

export async function deleteReceipt(id: string): Promise<ReceiptState> {
  const me = await requireUser()
  const r = await editable(id, me)
  if (!r) return { error: "That receipt can't be removed now." }
  await db.receipt.delete({ where: { id } })
  await removeReceiptFile(r.file)
  await retotalClaim(r.claimId)
  revalidatePath("/receipts")
  redirect("/receipts")
}

/** Sends their current claim to accounts. */
export async function sendClaim(claimId: string): Promise<ReceiptState> {
  const me = await requireUser()
  const c = await db.claim.findUnique({ where: { id: claimId }, include: { _count: { select: { receipts: true } } } })
  if (!c || c.userId !== me.id || (c.status !== "DRAFT" && c.status !== "SENT_BACK")) return { error: "That claim can't be sent." }
  if (!c._count.receipts) return { error: "Add a receipt first." }
  const again = c.status === "SENT_BACK"
  await db.claim.update({ where: { id: c.id }, data: { status: "SENT", sentAt: new Date(), sentBackAt: null } })
  const res = await emailClaim(c.id, again ? "resent" : "sent")
  revalidatePath("/receipts")
  return res.ok ? { ok: "Sent. Accounts have it." } : { error: `Saved as sent, but the email didn't go: ${res.error}. An admin can resend it.` }
}


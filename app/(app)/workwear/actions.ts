"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { requirePerm, requireUser } from "@/lib/dal"
import { SIZE_FIELDS, defaultSize, sizeOptions, sizesOf, type Sizes, type WorkwearStatus } from "@/lib/workwear"
import { tellAdminsWorkwear, tellPersonWorkwear } from "@/lib/workwear-mail"
import type { AdminState } from "../admin/actions"

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim()
const done = () => {
  revalidatePath("/me")
  revalidatePath("/workwear")
  revalidatePath("/admin/workwear")
  revalidatePath("/admin/workwear/items")
}

// ---------- everyone ----------

/** Their clothing sizes, from Me. A size left on "Not set" is cleared. */
export async function saveSizes(_: AdminState, f: FormData): Promise<AdminState> {
  const me = await requireUser()
  const raw: Record<string, string> = {}
  for (const field of SIZE_FIELDS) raw[field.key] = str(f, field.key)
  raw.notes = str(f, "notes")
  const sizes: Sizes = sizesOf(raw)
  await db.user.update({ where: { id: me.id }, data: { sizes, sizesAt: new Date() } })
  done()
  return { ok: "Sizes saved." }
}

/** Asks for an item: its size (one of its sizes, when it has them), how many and a note. */
export async function requestItem(_: AdminState, f: FormData): Promise<AdminState> {
  const me = await requireUser()
  const item = await db.workwearItem.findUnique({ where: { id: str(f, "itemId") } })
  if (!item || !item.active) return { error: "That item isn't on the list any more." }
  const opts = sizeOptions(item)
  let size = str(f, "size")
  if (opts.length) {
    if (!size) {
      const user = await db.user.findUnique({ where: { id: me.id }, select: { sizes: true } })
      size = defaultSize(item, sizesOf(user?.sizes))
    }
    if (!opts.some((o) => o.value === size)) return { error: "Choose a size." }
    size = opts.find((o) => o.value === size)!.label
  } else size = ""
  const qty = Math.round(Number(str(f, "qty")) || 1)
  if (qty < 1 || qty > item.maxQty) return { error: `Ask for between 1 and ${item.maxQty}.` }
  const r = await db.workwearRequest.create({ data: { userId: me.id, itemId: item.id, item: item.name, size, qty, note: str(f, "note").slice(0, 300) } })
  await tellAdminsWorkwear(r.id)
  done()
  return { ok: `Asked for ${qty > 1 ? `${qty} × ` : ""}${item.name}. An admin will sort it out.` }
}

/** Takes back a request an admin hasn't acted on yet. */
export async function cancelRequest(id: string): Promise<AdminState> {
  const me = await requireUser()
  const r = await db.workwearRequest.findUnique({ where: { id } })
  if (!r || r.userId !== me.id) return { error: "That isn't your request." }
  if (r.status !== "REQUESTED") return { error: "An admin has already acted on that one. Ask them to change it." }
  await db.workwearRequest.update({ where: { id }, data: { status: "CANCELLED" } })
  done()
  return { ok: "Cancelled." }
}

// ---------- admins ----------

const NEXT: Record<string, WorkwearStatus[]> = {
  REQUESTED: ["ORDERED", "GIVEN", "DECLINED"],
  ORDERED: ["GIVEN", "DECLINED"],
  GIVEN: [],
  DECLINED: ["REQUESTED"],
  CANCELLED: [],
}
const SAID: Record<WorkwearStatus, string> = { ORDERED: "Marked as ordered.", GIVEN: "Marked as handed over.", DECLINED: "Declined.", REQUESTED: "Moved back to requested.", CANCELLED: "Cancelled." }

/** Moves a request on: Ordered, Handed Over or Declined (with an optional note they see), or a declined one back. */
export async function setRequestStatus(id: string, status: WorkwearStatus, note = ""): Promise<AdminState> {
  const me = await requirePerm("workwear", "manage")
  const r = await db.workwearRequest.findUnique({ where: { id } })
  if (!r) return { error: "That request has gone." }
  if (!NEXT[r.status]?.includes(status)) return { error: "That request has already moved on. Refresh the page." }
  await db.workwearRequest.update({
    where: { id },
    data: { status, decidedById: me.id, decidedAt: new Date(), decisionNote: note.trim().slice(0, 300) }, // each step's own note (they see the latest)
  })
  // they hear about Ordered, Handed Over and Declined; moving one back to Requested is an admin tidy-up, so no email
  if (status !== "REQUESTED") await tellPersonWorkwear(id)
  done()
  return { ok: SAID[status] }
}

export async function setItemActive(id: string, active: boolean): Promise<AdminState> {
  await requirePerm("workwear", "items")
  await db.workwearItem.update({ where: { id }, data: { active } })
  done()
  return { ok: active ? "Back on the list." : "Hidden from the list. Past requests keep it." }
}

/** Swaps an item with the one above or below it. */
export async function moveItem(id: string, dir: -1 | 1): Promise<AdminState> {
  await requirePerm("workwear", "items")
  const all = await db.workwearItem.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true } })
  const i = all.findIndex((x) => x.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= all.length) return
  ;[all[i], all[j]] = [all[j], all[i]]
  await db.$transaction(all.map((x, n) => db.workwearItem.update({ where: { id: x.id }, data: { position: n + 1 } })))
  done()
}

/** Deletes an item nobody has asked for; others are hidden instead, so past requests keep their photo. */
export async function deleteItem(id: string): Promise<AdminState> {
  await requirePerm("workwear", "items")
  const used = await db.workwearRequest.count({ where: { itemId: id } })
  if (used) return { error: "People have asked for this one, so hide it instead." }
  await db.workwearItem.delete({ where: { id } })
  done()
  return { ok: "Deleted." }
}

"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { db } from "@/lib/db"
import { requirePerm, requireUser } from "@/lib/dal"
import { cleanLeaveDays } from "@/lib/leave-days"
import { cancelLeave, decideLeave, requestLeave, repayLeave } from "@/lib/leave"
import { parseHours, showHours } from "@/lib/hours"
import { titleCase } from "@/lib/names"
import { addresses, isEmail } from "@/lib/mail"
import type { AdminState } from "../admin/actions"

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim()
const done = () => {
  revalidatePath("/leave")
  revalidatePath("/admin/leave")
  revalidatePath("/week")
  revalidatePath("/")
}

/** A request from the Apply form: type, range, the days and hours on each (JSON), and a note. */
export async function applyForLeave(_: AdminState, f: FormData): Promise<AdminState> {
  const me = await requireUser()
  const from = str(f, "from")
  const to = str(f, "to")
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) return { error: "Choose the first and last day." }
  let raw: unknown
  try {
    raw = JSON.parse(str(f, "days") || "[]")
  } catch {
    raw = null
  }
  const days = cleanLeaveDays(raw, from, to)
  if (typeof days === "string") return { error: days }
  const res = await requestLeave(me.id, str(f, "typeId"), days, str(f, "note"))
  if ("error" in res) return { error: res.error }
  done()
  const q = new URLSearchParams({ done: res.approved ? "approved" : "asked", ...(res.skipped.length ? { skipped: String(res.skipped.length) } : {}), ...(res.holidaysLeftOut ? { holidays: String(res.holidaysLeftOut) } : {}) })
  // applied from a week's Leave button: back to that week, which now shows it (or says it's waiting)
  if (str(f, "back") === "week") redirect(`/week?w=${from}&leave=${res.approved ? "approved" : "asked"}${res.holidaysLeftOut ? `&holidays=${res.holidaysLeftOut}` : ""}`)
  redirect(`/leave?${q}`)
}

export async function cancelMyLeave(id: string): Promise<AdminState> {
  const me = await requireUser()
  const r = await db.leaveRequest.findUnique({ where: { id } })
  if (!r || r.userId !== me.id) return { error: "That isn't your leave." }
  const res = await cancelLeave(id)
  if ("error" in res) return { error: res.error }
  done()
  return { ok: res.onSent ? "Cancelled. Some days were on a timesheet already sent; ask an admin to fix that one." : "Cancelled. It's off your timesheets." }
}

// ---------- admins ----------

export async function approveLeave(id: string, note = ""): Promise<AdminState> {
  const me = await requirePerm("leave", "manage")
  const res = await decideLeave(id, me.id, true, note.trim())
  if ("error" in res) return { error: res.error }
  done()
  return { ok: res.skipped.length ? `Approved. ${res.skipped.length} day(s) were on a timesheet already sent, so they weren't added.` : "Approved. It's on their timesheets." }
}

export async function declineLeave(id: string, note = ""): Promise<AdminState> {
  const me = await requirePerm("leave", "manage")
  const res = await decideLeave(id, me.id, false, note.trim())
  if ("error" in res) return { error: res.error }
  done()
  return { ok: "Declined. They've been emailed." }
}

export async function adminCancelLeave(id: string): Promise<AdminState> {
  await requirePerm("leave", "manage")
  const res = await cancelLeave(id)
  if ("error" in res) return { error: res.error }
  done()
  return { ok: "Cancelled. It's off their unsent timesheets." }
}

/** Settings › Leave: default hours, the types (name, needs an admin, shown) and people's own hours. */
export async function saveLeaveSettings(_: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("settings")
  const def = parseHours(str(f, "leaveDay"))
  if (def == null || def <= 0 || def > 24 * 60) return { error: "Hours a leave day fills in: use hours like 7.6." }
  const leaveTo = addresses(str(f, "leaveTo"))
  const leaveCc = addresses(str(f, "leaveCc"))
  if ([...leaveTo, ...leaveCc].some((a) => !isEmail(a))) return { error: "One of the leave request addresses doesn't look right." }
  const types = await db.leaveType.findMany()
  for (const t of types) {
    const name = titleCase(str(f, `name_${t.id}`)).slice(0, 60)
    const paid = f.get(`paid_${t.id}`) === "on"
    await db.leaveType.update({ where: { id: t.id }, data: { name: name || t.name, paid, autoApprove: f.get(`auto_${t.id}`) === "on", active: f.get(`active_${t.id}`) === "on" } })
    if (paid !== t.paid) await repayLeave(t.id, paid)
  }
  const added = titleCase(str(f, "name_new")).slice(0, 60)
  if (added) await db.leaveType.create({ data: { name: added, paid: f.get("paid_new") === "on", autoApprove: f.get("auto_new") === "on", position: types.length } })
  const people = await db.user.findMany({ select: { id: true } })
  for (const p of people) {
    const v = str(f, `pp_${p.id}`)
    if (!f.has(`pp_${p.id}`)) continue
    const min = v ? parseHours(v) : null
    if (v && (min == null || min <= 0 || min > 24 * 60)) return { error: `Use hours like 3.8 for people's own leave days (or blank).` }
    await db.user.update({ where: { id: p.id }, data: { leaveDayMin: min } })
  }
  await db.settings.update({ where: { id: 1 }, data: { leaveDayMin: def, leaveTo: leaveTo.join(", "), leaveCc: leaveCc.join(", ") } })
  revalidatePath("/admin/settings")
  return { ok: `Saved. A leave day is ${showHours(def)}h unless someone has their own.` }
}

import "server-only"
import { db } from "@/lib/db"
import { appUrl, sendMail } from "@/lib/mail"
import { getSettings } from "@/lib/settings"
import { dayLong, fromDb, showHours, toDb } from "@/lib/hours"
import { retotal, sheetFor } from "@/lib/timesheets"
import { leaveTotal, type LeaveDay } from "@/lib/leave-days"

// Leave: a request (type, days and hours) is approved automatically or by an admin, depending on its type. Approved
// leave goes onto the person's timesheets: each day gets the type and its hours, tagged and not counted as worked.
// In that week the person confirms they're still taking it before they can send.

export const daysOfRequest = (r: { days: unknown }) => (Array.isArray(r.days) ? (r.days as LeaveDay[]) : [])

/** Hours a leave day fills in for this person: their own, else Settings'. */
export async function leaveDayMinFor(userId: string) {
  const [u, s] = await Promise.all([db.user.findUnique({ where: { id: userId }, select: { leaveDayMin: true } }), getSettings()])
  return u?.leaveDayMin ?? s.leaveDayMin
}

/** "Mon 14 Dec – Wed 16 Dec" or "Mon 14 Dec" */
export function leaveSpan(days: LeaveDay[]) {
  if (!days.length) return "No days"
  const f = (d: string) => new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)).replace(",", "")
  const a = days[0].date
  const b = days[days.length - 1].date
  return a === b ? f(a) : `${f(a)} – ${f(b)}`
}

/** Makes a request. Types that don't need an admin are approved (and on the timesheets) straight away. */
export async function requestLeave(userId: string, typeId: string, days: LeaveDay[], note: string) {
  const type = await db.leaveType.findUnique({ where: { id: typeId } })
  if (!type || !type.active) return { error: "Choose a type of leave." }
  const clash = await db.leaveRequest.findFirst({
    where: { userId, status: { in: ["PENDING", "APPROVED"] }, fromDate: { lte: toDb(days[days.length - 1].date) }, toDate: { gte: toDb(days[0].date) } },
    include: { type: true },
  })
  if (clash && daysOfRequest(clash).some((d) => days.some((x) => x.date === d.date))) {
    return { error: `You already have ${clash.type.name.toLowerCase()} on some of these days (${leaveSpan(daysOfRequest(clash))}). Cancel or change that first.` }
  }
  const r = await db.leaveRequest.create({
    data: { userId, typeId, days, fromDate: toDb(days[0].date), toDate: toDb(days[days.length - 1].date), note: note.slice(0, 500), status: type.autoApprove ? "APPROVED" : "PENDING", decidedAt: type.autoApprove ? new Date() : null },
  })
  if (type.autoApprove) {
    const skipped = await applyLeave(r.id)
    return { ok: true as const, approved: true, skipped }
  }
  await tellAdmins(r.id)
  return { ok: true as const, approved: false, skipped: [] as string[] }
}

/**
 * Puts approved leave on the timesheets: each day gets the type and hours (unconfirmed). A timesheet that's already
 * been sent is left alone; those dates are returned so the person or an admin can sort it out.
 */
export async function applyLeave(requestId: string) {
  const r = await db.leaveRequest.findUnique({ where: { id: requestId } })
  if (!r || r.status !== "APPROVED") return []
  const skipped: string[] = []
  const touched = new Set<string>()
  for (const d of daysOfRequest(r)) {
    const sheet = await sheetFor(r.userId, d.date)
    if (sheet.status === "SENT") {
      skipped.push(d.date)
      continue
    }
    const data = { leaveTypeId: r.typeId, leaveMin: d.min, leaveRequestId: r.id, leaveConfirmed: false }
    await db.day.upsert({
      where: { timesheetId_date: { timesheetId: sheet.id, date: toDb(d.date) } },
      update: data,
      create: { timesheetId: sheet.id, date: toDb(d.date), breakMin: 0, addons: [], ...data },
    })
    touched.add(sheet.id)
  }
  for (const id of touched) await retotal(id)
  return skipped
}

/** Takes a request's leave off unsent timesheets (some dates, or all). Days left with nothing in them go. */
async function unapply(requestId: string, dates?: string[]) {
  const rows = await db.day.findMany({
    where: { leaveRequestId: requestId, timesheet: { status: { not: "SENT" } }, ...(dates ? { date: { in: dates.map(toDb) } } : {}) },
    include: { _count: { select: { entries: true } } },
  })
  const touched = new Set<string>()
  for (const d of rows) {
    if (!d._count.entries && !d.notes && !d.addons.length) await db.day.delete({ where: { id: d.id } })
    else await db.day.update({ where: { id: d.id }, data: { leaveTypeId: null, leaveMin: 0, leaveRequestId: null, leaveConfirmed: false } })
    touched.add(d.timesheetId)
  }
  for (const id of touched) await retotal(id)
}

/** An admin approves or declines a pending request. */
export async function decideLeave(requestId: string, adminId: string, approve: boolean, note: string) {
  const r = await db.leaveRequest.findUnique({ where: { id: requestId } })
  if (!r || r.status !== "PENDING") return { error: "That request has already been dealt with." }
  await db.leaveRequest.update({ where: { id: requestId }, data: { status: approve ? "APPROVED" : "DECLINED", decidedById: adminId, decidedAt: new Date(), decisionNote: note.slice(0, 300) } })
  const skipped = approve ? await applyLeave(requestId) : []
  await tellWorker(requestId)
  return { ok: true as const, skipped }
}

/** Cancels a request (pending or approved): its leave comes off any unsent timesheets. */
export async function cancelLeave(requestId: string) {
  const r = await db.leaveRequest.findUnique({ where: { id: requestId } })
  if (!r || (r.status !== "PENDING" && r.status !== "APPROVED")) return { error: "That leave can't be cancelled." }
  await db.leaveRequest.update({ where: { id: requestId }, data: { status: "CANCELLED" } })
  await unapply(requestId)
  const sent = await db.day.count({ where: { leaveRequestId: requestId } })
  return { ok: true as const, onSent: sent }
}

/** From the week: not taking the leave on this day after all. The request drops the day (and is cancelled when none are left). */
export async function dropLeaveDay(sheetId: string, date: string) {
  const day = await db.day.findUnique({ where: { timesheetId_date: { timesheetId: sheetId, date: toDb(date) } } })
  if (!day?.leaveRequestId) return
  const r = await db.leaveRequest.findUnique({ where: { id: day.leaveRequestId } })
  await unapply(day.leaveRequestId, [date])
  if (r) {
    const left = daysOfRequest(r).filter((d) => d.date !== date)
    await db.leaveRequest.update({
      where: { id: r.id },
      data: left.length ? { days: left, fromDate: toDb(left[0].date), toDate: toDb(left[left.length - 1].date) } : { status: "CANCELLED" },
    })
  }
}

/** "Still taking it": confirms the leave on every day of this timesheet. */
export async function confirmLeave(sheetId: string) {
  await db.day.updateMany({ where: { timesheetId: sheetId, leaveMin: { gt: 0 } }, data: { leaveConfirmed: true } })
}

// ---------- emails ----------

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
const mail = (lines: string[], button: string, href: string) =>
  `<div style="font-family:'Plus Jakarta Sans','Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;color:#1f1c3b;line-height:1.5;">${lines.map((l) => `<p>${esc(l)}</p>`).join("")}<p><a href="${href}" style="display:inline-block;background:#2b2849;color:#fff;border-radius:999px;padding:12px 22px;font-weight:700;text-decoration:none;">${button}</a></p></div>`

async function full(requestId: string) {
  return db.leaveRequest.findUnique({ where: { id: requestId }, include: { user: { select: { name: true, email: true } }, type: true, decidedBy: { select: { name: true } } } })
}

/** A request needs an admin: every admin is emailed. Best effort. */
async function tellAdmins(requestId: string) {
  const [r, s, admins] = await Promise.all([full(requestId), getSettings(), db.user.findMany({ where: { role: "ADMIN", active: true }, select: { email: true } })])
  if (!r || !admins.length) return
  const days = daysOfRequest(r)
  const lines = [`${r.user.name} asked for ${r.type.name.toLowerCase()}: ${leaveSpan(days)} (${showHours(leaveTotal(days))}h over ${days.length} day${days.length === 1 ? "" : "s"}).`, r.note ? `“${r.note}”` : ""].filter(Boolean)
  await sendMail(s, {
    to: admins.map((a) => a.email),
    replyTo: `${r.user.name} <${r.user.email}>`,
    subject: `Leave request · ${r.user.name} · ${r.type.name} · ${leaveSpan(days)}`,
    html: mail(lines, "Approve or Decline", `${appUrl()}/admin/leave`),
    text: `${lines.join("\n")}\n\n${appUrl()}/admin/leave`,
  }).catch((e) => console.warn("Leave request email not sent:", e instanceof Error ? e.message : e))
}

/** The person hears back when an admin decides. Best effort. */
async function tellWorker(requestId: string) {
  const [r, s] = await Promise.all([full(requestId), getSettings()])
  if (!r) return
  const days = daysOfRequest(r)
  const ok = r.status === "APPROVED"
  const lines = [
    `Hi ${r.user.name.split(" ")[0]},`,
    `Your ${r.type.name.toLowerCase()} for ${leaveSpan(days)} was ${ok ? "approved" : "declined"}${r.decidedBy ? ` by ${r.decidedBy.name}` : ""}.${r.decisionNote ? ` “${r.decisionNote}”` : ""}`,
    ok ? `It's on your timesheet${days.length > 1 ? "s" : ""}. In that week, press Confirm if you're still taking it.` : "",
  ].filter(Boolean)
  await sendMail(s, {
    to: r.user.email,
    subject: `Your ${r.type.name.toLowerCase()} for ${leaveSpan(days)} was ${ok ? "approved" : "declined"}`,
    html: mail(lines, "Open Leave", `${appUrl()}/leave`),
    text: `${lines.join("\n")}\n\n${appUrl()}/leave`,
  }).catch((e) => console.warn("Leave decision email not sent:", e instanceof Error ? e.message : e))
}

export const dayName = (d: Date | string) => dayLong(typeof d === "string" ? d : fromDb(d))

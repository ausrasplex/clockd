import "server-only"
import { db } from "@/lib/db"
import { peopleWho } from "@/lib/access"
import { addresses, appUrl } from "@/lib/mail"
import { firstName, sendNotice } from "@/lib/notify"
import { getSettings } from "@/lib/settings"
import { dayLong, fromDb, showHours, toDb } from "@/lib/hours"
import { retotal, sheetFor } from "@/lib/timesheets"
import { leaveTotal, type LeaveDay } from "@/lib/leave-days"
import { holidayDates } from "@/lib/holidays"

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

/**
 * Makes a request. Types that don't need an admin are approved (and on the timesheets) straight away. Public holidays
 * (for the person's state) are left out: the holiday's hours cover those days.
 */
export async function requestLeave(userId: string, typeId: string, asked: LeaveDay[], note: string) {
  const type = await db.leaveType.findUnique({ where: { id: typeId } })
  if (!type || !type.active) return { error: "Choose a type of leave." }
  const holidays = await holidayDates(userId, asked[0].date, asked[asked.length - 1].date)
  const days = asked.filter((d) => !holidays.has(d.date))
  if (!days.length) return { error: "Those days are public holidays, so there's no leave to take." }
  const holidaysLeftOut = asked.length - days.length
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
    return { ok: true as const, approved: true, skipped, holidaysLeftOut }
  }
  await tellAdmins(r.id)
  return { ok: true as const, approved: false, skipped: [] as string[], holidaysLeftOut }
}

/**
 * Puts approved leave on the timesheets: each day gets the type and hours (unconfirmed). A timesheet that's already
 * been sent is left alone; those dates are returned so the person or an admin can sort it out.
 */
export async function applyLeave(requestId: string) {
  const r = await db.leaveRequest.findUnique({ where: { id: requestId }, include: { type: { select: { paid: true } } } })
  if (!r || r.status !== "APPROVED") return []
  const skipped: string[] = []
  const touched = new Set<string>()
  for (const d of daysOfRequest(r)) {
    const sheet = await sheetFor(r.userId, d.date)
    if (sheet.status === "SENT") {
      skipped.push(d.date)
      continue
    }
    const data = { leaveTypeId: r.typeId, leaveMin: d.min, leaveUnpaid: !r.type.paid, leaveRequestId: r.id, leaveConfirmed: false }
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
    else await db.day.update({ where: { id: d.id }, data: { leaveTypeId: null, leaveMin: 0, leaveUnpaid: false, leaveRequestId: null, leaveConfirmed: false } })
    touched.add(d.timesheetId)
  }
  for (const id of touched) await retotal(id)
}

/** A kind of leave became paid or unpaid: timesheets that haven't been sent follow it; sent ones keep what they had. */
export async function repayLeave(typeId: string, paid: boolean) {
  const where = { leaveTypeId: typeId, leaveMin: { gt: 0 }, timesheet: { status: { not: "SENT" as const } } }
  const rows = await db.day.findMany({ where, select: { timesheetId: true }, distinct: ["timesheetId"] })
  await db.day.updateMany({ where, data: { leaveUnpaid: !paid } })
  for (const r of rows) await retotal(r.timesheetId)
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
// The text of each comes from its template (Settings › Email Templates).

async function full(requestId: string) {
  return db.leaveRequest.findUnique({ where: { id: requestId }, include: { user: { select: { name: true, email: true } }, type: true, decidedBy: { select: { name: true } } } })
}

function leaveValues(r: NonNullable<Awaited<ReturnType<typeof full>>>) {
  const days = daysOfRequest(r)
  return {
    name: r.user.name,
    firstName: firstName(r.user.name),
    type: r.type.name.toLowerCase(),
    Type: r.type.name,
    days: leaveSpan(days),
    hours: showHours(leaveTotal(days)),
    count: String(days.length),
  }
}

/**
 * A request needs approving: it goes to Settings › Leave's addresses, or when that's blank, everyone who can approve
 * leave (admins, and roles with Leave › Approve). Best effort.
 */
async function tellAdmins(requestId: string) {
  const [r, s, admins] = await Promise.all([full(requestId), getSettings(), peopleWho("leave", "manage")])
  if (!r) return
  const set = addresses(s.leaveTo)
  const to = set.length ? set : admins.map((a) => a.email)
  if (!to.length) return
  await sendNotice(s, "leaveRequest", { to, cc: addresses(s.leaveCc), replyTo: `${r.user.name} <${r.user.email}>` }, { ...leaveValues(r), note: r.note }, { href: `${appUrl()}/admin/leave` }).catch((e) =>
    console.warn("Leave request email not sent:", e instanceof Error ? e.message : e)
  )
}

/** The person hears back when an admin decides. Best effort. */
async function tellWorker(requestId: string) {
  const [r, s] = await Promise.all([full(requestId), getSettings()])
  if (!r) return
  const ok = r.status === "APPROVED"
  await sendNotice(s, ok ? "leaveApproved" : "leaveDeclined", { to: r.user.email }, { ...leaveValues(r), admin: r.decidedBy?.name || "an admin", note: r.decisionNote ?? "" }, { href: `${appUrl()}/leave` }).catch((e) =>
    console.warn("Leave decision email not sent:", e instanceof Error ? e.message : e)
  )
}

export const dayName = (d: Date | string) => dayLong(typeof d === "string" ? d : fromDb(d))

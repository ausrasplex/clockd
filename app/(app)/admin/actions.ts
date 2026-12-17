"use server"

import { revalidatePath } from "next/cache"
import { jobLabelOf, nameKey, titleCase } from "@/lib/names"
import { linkSites, renameJob } from "@/lib/sites"
import { redirect } from "next/navigation"
import { db } from "@/lib/db"
import { requirePerm, type Me } from "@/lib/dal"
import { cleanPerms, within } from "@/lib/roles"
import { checkDay, describeChanges, jobOptions } from "@/lib/editor-data"
import { dayShort, fromDb, isDateStr, mondayOf, parseHours, parseTime, toDb } from "@/lib/hours"
import { addresses, isEmail, MailError, sendMail } from "@/lib/mail"
import { renderNotice, sendInviteEmail, sendResetEmail, tellWorker } from "@/lib/notify"
import { seal } from "@/lib/secret"
import { emailSheet } from "@/lib/send"
import { getSettings } from "@/lib/settings"
import { newToken, hashToken } from "@/lib/tokens"
import { INVITE_DAYS } from "@/lib/invites"
import { loadSheet, logHistory, rangeOf, retotal, saveDay, sheetDates, type DayInput } from "@/lib/timesheets"
import type { DayState } from "@/components/week/types"

export type AdminState = { error?: string; ok?: string } | undefined

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim()
const on = (f: FormData, k: string) => f.get(k) === "on"

// ---------- timesheets ----------

/** An admin's edit: saves every day, records what changed and why, emails payroll an AMENDED copy and tells the worker. */
export async function amendSheet(sheetId: string, days: DayState[], reason: string, emailPayroll: boolean, tell: boolean) {
  const me = await requirePerm("timesheets", "manage")
  const sheet = await loadSheet(sheetId)
  if (!sheet) return { error: "That timesheet doesn't exist." }
  if (!reason.trim()) return { error: "Add a reason for the change." }
  const dates = sheetDates(sheet)
  const jobs = new Map((await jobOptions()).map((j) => [j.id, j.label]))

  const before = new Map<string, DayInput>()
  for (const d of sheet.days) {
    const input = checkDay(
      {
        date: fromDb(d.date),
        breakMin: d.breakMin,
        notes: d.notes,
        addons: d.addons,
        entries: d.entries.map((e) => ({
          key: e.id,
          jobId: e.jobId,
          jobLabel: e.jobLabel,
          start: e.startMin != null ? `${Math.floor(e.startMin / 60)}:${String(e.startMin % 60).padStart(2, "0")}` : "",
          finish: e.finishMin != null ? `${Math.floor(e.finishMin / 60)}:${String(e.finishMin % 60).padStart(2, "0")}` : "",
          normal: e.normalMin != null ? String(e.normalMin / 60) : "",
          ot: e.otMin != null ? String(e.otMin / 60) : "",
          ot2: e.ot2Min != null ? String(e.ot2Min / 60) : "",
        })),
      },
      sheet.mode,
      dates,
      jobs
    )
    if (!("error" in input)) before.set(input.date, input)
  }
  const after = new Map<string, DayInput>()
  for (const d of days) {
    const input = checkDay(d, sheet.mode, dates, jobs)
    if ("error" in input) return { error: `${dayShort(d.date)}: ${input.error}` }
    after.set(input.date, input)
  }

  const changes = dates.flatMap((date) => describeChanges(before.get(date), after.get(date), sheet.mode, dayShort(date).split(" ")[0]))
  if (!changes.length) return { error: "Nothing has changed." }

  for (const date of dates) {
    const a = after.get(date) ?? { date, breakMin: 0, notes: "", addons: [], entries: [] }
    if (after.has(date) || before.has(date)) await saveDay(sheetId, a)
  }
  const previousSentAt = sheet.sentAt
  const wasSent = sheet.status === "SENT"
  if (wasSent) await linkSites(sheetId)
  await db.timesheet.update({ where: { id: sheetId }, data: wasSent ? { amendedAt: new Date() } : {} })
  await logHistory(sheetId, me.id, "edited", `Edited by ${me.name}: ${changes.join("; ")}. Reason: ${reason}`)

  const s = await getSettings()
  if (wasSent && emailPayroll) await emailSheet(sheetId, { kind: "amended", changes, reason, previousSentAt }, me.id)
  if (tell) {
    try {
      await tellWorker(s, sheet.user, sheetId, "sheetChanged", { admin: me.name, range: rangeOf(sheet), changes: changes.join("; "), reason })
    } catch {
      // telling them is a courtesy; the change is saved either way
    }
  }
  revalidatePath("/admin")
  redirect(`/admin/timesheets/${sheetId}?saved=1`)
}

/** Sends a timesheet back: unlocks it for the worker, emails payroll to ignore it, and tells the worker what to fix. */
export async function sendBack(sheetId: string, _: AdminState, f: FormData): Promise<AdminState> {
  const me = await requirePerm("timesheets", "manage")
  const note = str(f, "note").slice(0, 1000)
  if (!note) return { error: "Say what needs fixing." }
  const sheet = await loadSheet(sheetId)
  if (!sheet || sheet.status !== "SENT") return { error: "Only a sent timesheet can be sent back." }
  const previousSentAt = sheet.sentAt
  await db.timesheet.update({ where: { id: sheetId }, data: { status: "SENT_BACK", sentBackAt: new Date(), sendBackNote: note } })
  await logHistory(sheetId, me.id, "sent_back", `Sent back by ${me.name}: ${note}`)
  if (sheet.emailStatus === "DELIVERED") await emailSheet(sheetId, { kind: "ignore", note, previousSentAt }, me.id)
  try {
    await tellWorker(await getSettings(), sheet.user, sheetId, "sheetSentBack", { admin: me.name, range: rangeOf(sheet), note })
  } catch {
    // they'll still see it on their home screen
  }
  revalidatePath("/admin")
  redirect(`/admin/timesheets/${sheetId}?back=1`)
}

/** Emails a sent timesheet to payroll again (after a failure, say). */
export async function resendSheet(sheetId: string): Promise<AdminState> {
  const me = await requirePerm("timesheets", "manage")
  const sheet = await loadSheet(sheetId)
  if (!sheet || sheet.status !== "SENT") return { error: "Only a sent timesheet can be emailed." }
  await logHistory(sheetId, me.id, "resent", `Resent by ${me.name}`)
  const res = await emailSheet(sheetId, sheet.amendedAt ? { kind: "amended", changes: [], reason: "", previousSentAt: sheet.sentAt } : { kind: "sent" }, me.id)
  revalidatePath(`/admin/timesheets/${sheetId}`)
  revalidatePath("/admin")
  return res.ok ? { ok: "Emailed." } : { error: res.error }
}

// ---------- people ----------

/** A role as the pickers post it: "WORKER", "ADMIN" or "role:<id>" (a custom role). */
type RoleChoice = { role: "ADMIN" | "WORKER"; customRoleId: string | null; name: string; perms: ReturnType<typeof cleanPerms> | null }

async function roleChoice(value: string): Promise<RoleChoice | null> {
  if (value === "ADMIN") return { role: "ADMIN", customRoleId: null, name: "an admin", perms: null }
  if (value === "WORKER" || !value) return { role: "WORKER", customRoleId: null, name: "a worker", perms: {} }
  if (!value.startsWith("role:")) return null
  const r = await db.customRole.findUnique({ where: { id: value.slice(5) } })
  return r ? { role: "WORKER", customRoleId: r.id, name: r.name, perms: cleanPerms(r.perms) } : null
}

/** Whether `me` may hand out this role: admins any; others only Worker or a role no bigger than their own. */
const mayGive = (me: Me, c: RoleChoice) => me.role === "ADMIN" || (c.role !== "ADMIN" && within(c.perms ?? {}, me.perms))

/**
 * Whether `me` may change someone (their role, switch them off, reset their password). Admins anyone; others only
 * workers and people whose role is no bigger than their own, and never themselves.
 */
async function mayChange(me: Me, userId: string) {
  if (me.role === "ADMIN") return true
  if (userId === me.id) return false
  const u = await db.user.findUnique({ where: { id: userId }, select: { role: true, customRole: { select: { perms: true } } } })
  return !!u && u.role !== "ADMIN" && within(cleanPerms(u.customRole?.perms), me.perms)
}

async function lastAdminGuard(userId: string) {
  const target = await db.user.findUnique({ where: { id: userId } })
  if (!target) return { error: "That person doesn't exist." } as const
  if (target.role === "ADMIN") {
    const admins = await db.user.count({ where: { role: "ADMIN", active: true } })
    if (admins <= 1 && target.active) return { error: "There has to be at least one admin." } as const
  }
  return { target } as const
}

export async function invite(_: AdminState, f: FormData): Promise<AdminState> {
  const me = await requirePerm("people", "manage")
  const email = str(f, "email").toLowerCase()
  const name = str(f, "name").slice(0, 100)
  const choice = await roleChoice(str(f, "role"))
  if (!choice) return { error: "That role has been deleted. Pick another." }
  if (!mayGive(me, choice)) return { error: "Only an admin can invite someone as that." }
  const role = choice.role
  if (!isEmail(email)) return { error: "Enter an email address." }
  if (await db.user.findUnique({ where: { email } })) return { error: "That person already has an account." }
  const s = await getSettings()
  const token = newToken()
  // one waiting invite per address: a new one replaces any before it
  await db.invite.updateMany({ where: { email, usedAt: null, cancelledAt: null }, data: { cancelledAt: new Date() } })
  const inv = await db.invite.create({
    data: { email, name: name || null, role, customRoleId: choice.customRoleId, tokenHash: hashToken(token), createdById: me.id, expiresAt: new Date(Date.now() + INVITE_DAYS * 864e5) },
  })
  try {
    await sendInviteEmail(s, email, token, role, me.name, name || null)
  } catch (e) {
    await db.invite.update({ where: { id: inv.id }, data: { cancelledAt: new Date() } })
    return { error: e instanceof MailError ? `The invite email couldn't be sent: ${e.message}` : "The invite email couldn't be sent." }
  }
  revalidatePath("/admin/people")
  return { ok: `Invite sent to ${email}.` }
}

export async function resendInvite(inviteId: string): Promise<AdminState> {
  const me = await requirePerm("people", "manage")
  const old = await db.invite.findUnique({ where: { id: inviteId }, include: { customRole: { select: { perms: true } } } })
  if (!old || old.usedAt) return { error: "That invite has already been used." }
  if (!mayGive(me, { role: old.role, customRoleId: old.customRoleId, name: "", perms: cleanPerms(old.customRole?.perms) })) return { error: "Only an admin can resend that invite." }
  const token = newToken()
  await db.invite.update({ where: { id: inviteId }, data: { tokenHash: hashToken(token), cancelledAt: null, expiresAt: new Date(Date.now() + INVITE_DAYS * 864e5) } })
  try {
    await sendInviteEmail(await getSettings(), old.email, token, old.role, me.name, old.name)
  } catch (e) {
    return { error: e instanceof MailError ? e.message : "The email couldn't be sent." }
  }
  revalidatePath("/admin/people")
  return { ok: `Sent again to ${old.email}.` }
}

export async function cancelInvite(inviteId: string) {
  await requirePerm("people", "manage")
  await db.invite.updateMany({ where: { id: inviteId, usedAt: null }, data: { cancelledAt: new Date() } })
  revalidatePath("/admin/people")
}

/** Gives someone a role: "ADMIN", "WORKER" or "role:<id>". There's always at least one admin. */
export async function setRole(userId: string, value: string): Promise<AdminState> {
  const me = await requirePerm("people", "manage")
  const choice = await roleChoice(value)
  if (!choice) return { error: "That role has been deleted. Pick another." }
  if (!mayGive(me, choice) || !(await mayChange(me, userId))) return { error: "Only an admin can make that change." }
  if (choice.role !== "ADMIN") {
    const g = await lastAdminGuard(userId)
    if ("error" in g) return { error: g.error }
  }
  const u = await db.user.update({ where: { id: userId }, data: { role: choice.role, customRoleId: choice.customRoleId } })
  revalidatePath("/admin/people")
  revalidatePath("/admin/roles")
  return { ok: `${u.name} is now ${choice.name}.` }
}

export async function setActive(userId: string, active: boolean): Promise<AdminState> {
  const me = await requirePerm("people", "manage")
  if (userId === me.id && !active) return { error: "You can't switch yourself off." }
  if (!(await mayChange(me, userId))) return { error: `Only an admin can switch them ${active ? "on" : "off"}.` }
  if (!active) {
    const g = await lastAdminGuard(userId)
    if ("error" in g) return { error: g.error }
    await db.session.deleteMany({ where: { userId } })
  }
  await db.user.update({ where: { id: userId }, data: { active } })
  revalidatePath("/admin/people")
  return { ok: active ? "Switched on." : "Switched off. Their timesheets stay." }
}

export async function sendReset(userId: string): Promise<AdminState> {
  const me = await requirePerm("people", "manage")
  if (!(await mayChange(me, userId))) return { error: "Only an admin can reset their password." }
  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user) return { error: "That person doesn't exist." }
  const token = newToken()
  await db.resetLink.create({ data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 864e5) } })
  try {
    await sendResetEmail(await getSettings(), user, token)
  } catch (e) {
    return { error: e instanceof MailError ? e.message : "The email couldn't be sent." }
  }
  return { ok: `Reset link sent to ${user.email}.` }
}

// ---------- jobs ----------

export async function addJob(_: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("jobs")
  const code = titleCase(str(f, "code")).toUpperCase().slice(0, 40)
  const name = titleCase(str(f, "name")).slice(0, 160)
  if (!code && !name) return { error: "Add a job number or a name." }
  const label = nameKey(jobLabelOf({ code, name }))
  if ((await db.job.findMany({ select: { code: true, name: true } })).some((j) => nameKey(jobLabelOf(j)) === label)) return { error: "That's already on the list." }
  await db.job.create({ data: { code, name } })
  revalidatePath("/admin/jobs")
  return { ok: "Added." }
}

export async function editJob(jobId: string, _: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("jobs")
  if (!str(f, "code") && !str(f, "name")) return { error: "Add a job number or a name." }
  const r = await renameJob(jobId, str(f, "code"), str(f, "name"))
  revalidatePath("/admin/jobs")
  return { ok: r.merged ? `Merged into ${r.label}, which was already on the list.` : "Saved." }
}

export async function archiveJob(jobId: string, archived: boolean) {
  await requirePerm("jobs")
  await db.job.update({ where: { id: jobId }, data: { archivedAt: archived ? new Date() : null } })
  revalidatePath("/admin/jobs")
}

/** Delete a job or site, but only one nothing has been booked to (no timesheet entries, no receipts). */
export async function deleteJob(jobId: string): Promise<AdminState> {
  await requirePerm("jobs")
  const job = await db.job.findUnique({ where: { id: jobId }, include: { _count: { select: { entries: true, receipts: true } } } })
  if (!job) return { error: "That job is already gone." }
  if (job._count.entries || job._count.receipts) return { error: "It's been used on timesheets or receipts, so it can only be hidden." }
  await db.job.delete({ where: { id: jobId } })
  revalidatePath("/admin/jobs")
  return { ok: `Deleted ${jobLabelOf(job)}.` }
}

// ---------- settings ----------

export async function saveEmailSettings(_: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("settings")
  const sendTo = addresses(str(f, "sendTo"))
  const cc = addresses(str(f, "cc"))
  if (!sendTo.length) return { error: "Add the address timesheets are sent to." }
  if ([...sendTo, ...cc].some((a) => !isEmail(a))) return { error: "One of the addresses doesn't look right." }
  const port = Number(str(f, "smtpPort") || 587)
  if (!Number.isInteger(port) || port < 1 || port > 65535) return { error: "The SMTP port should be a number like 587 or 465." }
  const mailFrom = str(f, "mailFrom")
  if (mailFrom && !isEmail(mailFrom)) return { error: "The From address doesn't look right." }
  const pass = String(f.get("smtpPass") ?? "")
  await db.settings.update({
    where: { id: 1 },
    data: {
      sendTo: sendTo.join(", "),
      cc: cc.join(", "),
      copyWorker: on(f, "copyWorker"),
      attachPdf: on(f, "attachPdf"),
      attachCsv: on(f, "attachCsv"),
      smtpHost: str(f, "smtpHost"),
      smtpPort: port,
      smtpSecure: on(f, "smtpSecure"),
      smtpUser: str(f, "smtpUser"),
      mailFrom,
      // a blank password box keeps the saved one; "clear" removes it
      ...(on(f, "clearPass") ? { smtpPassEnc: "" } : pass ? { smtpPassEnc: seal(pass) } : {}),
    },
  })
  revalidatePath("/admin/settings")
  return { ok: "Saved." }
}

export async function sendTestEmail(): Promise<AdminState> {
  const me = await requirePerm("settings")
  const s = await getSettings()
  try {
    await sendMail(s, { to: me.email, ...(await renderNotice(s, "test", { name: me.name, firstName: me.name.split(" ")[0] })) })
  } catch (e) {
    const note = e instanceof Error ? e.message : String(e)
    await db.settings.update({ where: { id: 1 }, data: { lastTestAt: new Date(), lastTestOk: false, lastTestNote: note.slice(0, 300) } })
    revalidatePath("/admin/settings")
    return { error: `It didn't send: ${note}` }
  }
  await db.settings.update({ where: { id: 1 }, data: { lastTestAt: new Date(), lastTestOk: true, lastTestNote: null } })
  revalidatePath("/admin/settings")
  return { ok: `Test sent to ${me.email}.` }
}

export async function saveFieldSettings(_: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("settings")
  const mode = str(f, "entryMode") === "TOTALS" ? "TOTALS" : "HOURS"
  const limit = (k: string) => {
    const v = str(f, k)
    if (!v) return null
    const m = parseHours(v)
    return m == null ? undefined : m
  }
  const daily = limit("otDaily")
  const weekly = limit("otWeekly")
  const fortnight = limit("otFortnight")
  if (daily === undefined || weekly === undefined || fortnight === undefined) return { error: "Use hours like 8 or 7.6 for the overtime limits." }
  const dayNotice = limit("dayNotice")
  if (dayNotice === undefined) return { error: "Use hours like 8 for the daily notice, or leave it blank." }
  const otTier1 = limit("otTier1")
  if (otTier1 === undefined || otTier1 === null) return { error: "Use hours like 2 for the time-and-a-half hours." }
  const periodDays = str(f, "periodDays") === "14" ? 14 : 7
  const anchorIn = str(f, "periodAnchor")
  if (periodDays === 14 && !isDateStr(anchorIn)) return { error: "Pick the date the first fortnight starts." }
  const anchor = isDateStr(anchorIn) ? mondayOf(anchorIn) : null
  const before = await getSettings()
  const defaultBreakMin = Math.round(Number(str(f, "defaultBreakMin") || 0))
  if (!(defaultBreakMin >= 0 && defaultBreakMin <= 240)) return { error: "The default break should be between 0 and 240 minutes." }
  await db.settings.update({
    where: { id: 1 },
    data: {
      entryMode: mode,
      breaksEnabled: on(f, "breaksEnabled"),
      defaultBreakMin,
      otDailyMin: daily,
      dayNoticeMin: dayNotice,
      otWeeklyMin: weekly,
      otFortnightMin: fortnight,
      weekendAllOt: on(f, "weekendAllOt"),
      periodDays,
      periodAnchor: anchor ? toDb(anchor) : null,
      otSplit: on(f, "otSplit"),
      otTier1Min: otTier1,
      sundayDouble: on(f, "sundayDouble"),
    },
  })
  // a new period: drafts nobody has started are dropped, so they're made again with it (ones with hours keep theirs)
  if (before.periodDays !== periodDays || (before.periodAnchor ? fromDb(before.periodAnchor) : null) !== anchor) {
    await db.timesheet.deleteMany({ where: { status: "DRAFT", days: { none: {} } } })
  }
  // drafts not yet touched follow the new way of entering hours; ones with hours keep theirs
  await db.timesheet.updateMany({ where: { status: "DRAFT", days: { none: {} } }, data: { mode, breaks: on(f, "breaksEnabled") } })
  await db.timesheet.updateMany({ where: { status: { in: ["DRAFT", "SENT_BACK"] } }, data: { breaks: on(f, "breaksEnabled") } })
  const open = await db.timesheet.findMany({ where: { status: { in: ["DRAFT", "SENT_BACK"] } }, select: { id: true } })
  for (const t of open) await retotal(t.id)
  revalidatePath("/admin/settings")
  return { ok: "Saved." }
}

export async function saveDueSettings(_: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("settings")
  const dueOffsetDays = Math.round(Number(str(f, "dueOffsetDays")))
  const dueMinute = parseTime(str(f, "dueTime"))
  const remindMin = Math.round(Number(str(f, "remindMin")))
  if (!(dueOffsetDays >= -6 && dueOffsetDays <= 6) || dueMinute == null || !(remindMin >= 0 && remindMin <= 10080)) return { error: "Check the due day, time and alert." }
  await db.settings.update({ where: { id: 1 }, data: { dueOffsetDays, dueMinute, remindMin } })
  revalidatePath("/admin/settings")
  return { ok: "Saved." }
}

// ---------- backups ----------

export async function backUpNow(): Promise<AdminState> {
  await requirePerm("settings")
  const { runBackup } = await import("@/lib/backup")
  const r = await runBackup()
  revalidatePath("/admin/settings")
  return r.ok ? { ok: `Backed up (${r.rows} rows).` } : { error: `The backup failed: ${r.error}` }
}

import "server-only"
import { db } from "@/lib/db"
import { addDays, computePeriod, fromDb, periodDates, periodEnd, periodRange, showHours, toDb, type DayIn, type Mode, type Period, type WeekResult, paidMin } from "@/lib/hours"
import { getSettings, periodOf, rulesOf } from "@/lib/settings"

// Loading, saving and totalling timesheets. Pages and actions go through these.

const include = {
  user: { select: { id: true, name: true, email: true } },
  days: { orderBy: { date: "asc" as const }, include: { entries: { orderBy: { position: "asc" as const } }, leaveType: { select: { name: true } } } },
}

export async function loadSheet(id: string) {
  return db.timesheet.findUnique({ where: { id }, include })
}
export type Sheet = NonNullable<Awaited<ReturnType<typeof loadSheet>>>

export const periodOfSheet = (s: { periodStart: Date; periodDays: number }): Period => ({ start: fromDb(s.periodStart), days: s.periodDays })

/** This person's timesheets that overlap a run of dates. */
/** How far ahead people can plan: about six months. */
export const PLAN_AHEAD_DAYS = 182

/** A period that hasn't started yet: planned ahead, and not sendable until it starts. */
export const isPlanned = (s: { periodStart: Date }, now: string) => fromDb(s.periodStart) > now

/** This person's timesheet covering a date, if they have one (never starts one). */
export async function sheetCovering(userId: string, date: string) {
  return (await overlapping(userId, date, date))[0] ?? null
}

async function overlapping(userId: string, from: string, to: string) {
  const near = await db.timesheet.findMany({ where: { userId, periodStart: { gte: toDb(addDays(from, -13)), lte: toDb(to) } }, include })
  return near.filter((t) => fromDb(t.periodStart) <= to && periodEnd(periodOfSheet(t)) >= from)
}

/**
 * This person's timesheet covering a date, started (empty, as a draft) if there isn't one yet. A new one follows the
 * period in Settings; if that would overlap one they already have (just after switching to fortnightly), it's a week.
 */
export async function sheetFor(userId: string, date: string) {
  const covering = (await overlapping(userId, date, date))[0]
  if (covering) return covering
  const s = await getSettings()
  let p = periodOf(s, date)
  if ((await overlapping(userId, p.start, periodEnd(p))).length) p = periodOf({ ...s, periodDays: 7 }, date)
  return db.timesheet.upsert({
    where: { userId_periodStart: { userId, periodStart: toDb(p.start) } },
    create: { userId, periodStart: toDb(p.start), periodDays: p.days, mode: s.entryMode, breaks: s.breaksEnabled },
    update: {},
    include,
  })
}

export const canWorkerEdit = (s: { status: string }) => s.status === "DRAFT" || s.status === "SENT_BACK"

export function dayIns(sheet: Sheet): DayIn[] {
  return sheet.days.map((d) => ({
    date: fromDb(d.date),
    breakMin: d.breakMin,
    entries: d.entries.map((e) => ({ startMin: e.startMin, finishMin: e.finishMin, normalMin: e.normalMin, otMin: e.otMin, ot2Min: e.ot2Min })),
    holidayMin: d.holidayMin,
  }))
}

export async function totalsOf(sheet: Sheet): Promise<WeekResult> {
  const s = await getSettings()
  return computePeriod(sheet.mode as Mode, dayIns(sheet), rulesOf(s, sheet.periodDays), sheet.breaks)
}

/** A timesheet's leave hours (all, and just the unpaid), and its total with the paid ones in: what every screen and email shows as the total. */
export const leaveOf = (sheet: Sheet) => sheet.days.reduce((a, d) => a + d.leaveMin, 0)
export const unpaidOf = (sheet: Sheet) => sheet.days.reduce((a, d) => a + (d.leaveUnpaid ? d.leaveMin : 0), 0)
export const paidOf = (sheet: Sheet, t: WeekResult) => paidMin({ totalMin: t.totalMin, leaveMin: leaveOf(sheet), unpaidMin: unpaidOf(sheet) })

/** Works the totals out again and saves them on the timesheet (lists read them from there). */
export async function retotal(id: string) {
  const sheet = await loadSheet(id)
  if (!sheet) return null
  const t = await totalsOf(sheet)
  const leaveMin = leaveOf(sheet)
  const holidayMin = sheet.days.reduce((a, d) => a + d.holidayMin, 0)
  await db.timesheet.update({ where: { id }, data: { totalMin: t.totalMin, normalMin: t.normalMin, otMin: t.otMin, ot15Min: t.ot15Min, ot2Min: t.ot2Min, leaveMin, unpaidMin: unpaidOf(sheet), holidayMin } })
  return t
}

export type EntryInput = {
  jobId: string | null
  jobLabel: string
  startMin: number | null
  finishMin: number | null
  normalMin: number | null
  otMin: number | null
  ot2Min: number | null
}
export type DayInput = { date: string; breakMin: number; notes: string; addons: string[]; entries: EntryInput[] }

/** Replaces one day's jobs, break, notes and add-ons (its leave and public holiday stay as they are). A day with nothing in it is removed. */
export async function saveDay(sheetId: string, input: DayInput) {
  const empty = !input.entries.length && !input.notes && !input.addons.length
  await db.$transaction(async (tx) => {
    const existing = await tx.day.findUnique({ where: { timesheetId_date: { timesheetId: sheetId, date: toDb(input.date) } } })
    if (empty && !existing?.leaveMin && !existing?.holidayName) {
      if (existing) await tx.day.delete({ where: { id: existing.id } })
      return
    }
    const day = existing
      ? await tx.day.update({ where: { id: existing.id }, data: { breakMin: input.breakMin, notes: input.notes, addons: input.addons } })
      : await tx.day.create({ data: { timesheetId: sheetId, date: toDb(input.date), breakMin: input.breakMin, notes: input.notes, addons: input.addons } })
    await tx.entry.deleteMany({ where: { dayId: day.id } })
    if (input.entries.length) {
      await tx.entry.createMany({ data: input.entries.map((e, i) => ({ ...e, dayId: day.id, position: i })) })
    }
  })
  return retotal(sheetId)
}

export const ADDONS = [
  { id: "travel", label: "Travel" },
  { id: "meal", label: "Meal Allowance" },
  { id: "leave", label: "Sick / Leave" },
] as const
export const addonLabel = (id: string) => ADDONS.find((a) => a.id === id)?.label ?? id

/** The week laid out for the email, PDF and CSV: one row per job per day. */
export type SheetRow = {
  date: string
  first: boolean // the first row of its day
  job: string
  start: number | null
  finish: number | null
  breakMin: number | null // on the first row of a day only
  normalMin: number | null // TOTALS mode
  otMin: number | null
  ot2Min: number | null
  hoursMin: number // this row's hours: the day's (after the break) when it's the only job, else the job's own time
  dayMin: number // the whole day's hours, after the break
  note: string
  leave?: boolean // a leave row: its hours are leave, not worked
  unpaid?: boolean // … and unpaid, so they are not in the totals
  holiday?: boolean // a public holiday row: its hours are paid normal hours, not worked
  holidayWorked?: boolean // a job worked on a public holiday (flagged; penalty rates can come later)
}

export const HOLIDAY_WORKED = "Worked on a public holiday"

export function rowsOf(sheet: Sheet): SheetRow[] {
  const rows: SheetRow[] = []
  const hoursMode = sheet.mode === "HOURS"
  for (const d of sheet.days) {
    const date = fromDb(d.date)
    const spans = d.entries.map((e) =>
      !hoursMode
        ? (e.normalMin ?? 0) + (e.otMin ?? 0) + (e.ot2Min ?? 0)
        : e.startMin != null && e.finishMin != null
          ? e.finishMin >= e.startMin
            ? e.finishMin - e.startMin
            : e.finishMin + 1440 - e.startMin
          : 0
    )
    const breakMin = hoursMode && sheet.breaks ? d.breakMin : 0
    const dayMin = Math.max(0, spans.reduce((t, m) => t + m, 0) - breakMin)
    const split = d.entries.length > 1
    d.entries.forEach((e, i) => {
      const last = i === d.entries.length - 1
      // one job: its hours are the day's (after the break). Several: each job's own time, and the day's total underneath.
      const dayNote = last && split && hoursMode ? `Day total ${showHours(dayMin)}h${breakMin ? " after break" : ""}` : ""
      rows.push({
        date,
        first: i === 0,
        job: e.jobLabel || "No job",
        start: e.startMin,
        finish: e.finishMin,
        breakMin: i === 0 && hoursMode && sheet.breaks ? d.breakMin : null,
        normalMin: e.normalMin,
        otMin: e.otMin,
        ot2Min: e.ot2Min,
        hoursMin: split ? spans[i] : dayMin,
        dayMin,
        note: [i === 0 && d.holidayName ? HOLIDAY_WORKED : "", last ? d.notes : "", dayNote].filter(Boolean).join(" · "),
        holidayWorked: !!d.holidayName || undefined,
      })
    })
    // a public holiday: its own row with its paid hours (normal hours, in the totals)
    if (d.holidayName) {
      rows.push({
        date,
        first: !d.entries.length,
        job: `Public Holiday · ${d.holidayName}`,
        start: null,
        finish: null,
        breakMin: null,
        normalMin: d.holidayMin,
        otMin: null,
        ot2Min: null,
        hoursMin: d.holidayMin,
        dayMin: d.holidayMin,
        note: d.entries.length ? "" : d.notes,
        holiday: true,
      })
    }
    // leave: its own row, so it's clear which hours are leave (in the totals unless unpaid, and never counted toward overtime)
    if (d.leaveMin > 0) {
      rows.push({
        date,
        first: !d.entries.length && !d.holidayName,
        job: d.leaveType?.name ?? "Leave",
        start: null,
        finish: null,
        breakMin: null,
        normalMin: null,
        otMin: null,
        ot2Min: null,
        hoursMin: d.leaveMin,
        dayMin: d.leaveMin,
        note: d.entries.length || d.holidayName ? "" : d.notes,
        leave: true,
        unpaid: d.leaveUnpaid || undefined,
      })
    }
  }
  return rows
}

/**
 * The period in weeks, each with its rows and totals: one for a weekly timesheet, two for a fortnight
 * (the email, PDF and screens show "Week 1" and "Week 2" headings with subtotals).
 */
export function weeksOf(sheet: Sheet, t: WeekResult) {
  const p = periodOfSheet(sheet)
  const rows = rowsOf(sheet)
  return Array.from({ length: Math.max(1, Math.round(p.days / 7)) }, (_, i) => {
    const start = addDays(p.start, i * 7)
    const end = addDays(start, 6)
    const days = t.days.filter((d) => d.date >= start && d.date <= end)
    const leaveMin = sheet.days.filter((d) => fromDb(d.date) >= start && fromDb(d.date) <= end && !d.leaveUnpaid).reduce((x, d) => x + d.leaveMin, 0)
    return {
      n: i + 1,
      label: `Week ${i + 1} · ${periodRange({ start, days: 7 })}`,
      totalMin: days.reduce((x, d) => x + d.workedMin + d.holidayMin, leaveMin),
      otMin: days.reduce((x, d) => x + d.otMin, 0),
      rows: rows.filter((r) => r.date >= start && r.date <= end),
    }
  })
}

export function addonsOf(sheet: Sheet) {
  return sheet.days.flatMap((d) => d.addons.map((a) => ({ date: fromDb(d.date), addon: a })))
}

export function daysWorked(sheet: Sheet) {
  return sheet.days.filter((d) => d.entries.length).length
}

export const sheetDates = (sheet: { periodStart: Date; periodDays: number }) => periodDates(periodOfSheet(sheet))

/** "Week" or "Fortnight", for headings: "Fortnight ending 20 Dec". */
export const periodNoun = (days: number) => (days === 14 ? "Fortnight" : "Week")

/** Prisma's part of "timesheets overlapping this period" (finish with overlaps(), as a period's length varies). */
export const nearPeriod = (p: Period) => ({ periodStart: { gte: toDb(addDays(p.start, -13)), lte: toDb(periodEnd(p)) } })
export const overlaps = (sheet: { periodStart: Date; periodDays: number }, p: Period) =>
  fromDb(sheet.periodStart) <= periodEnd(p) && endOf(sheet) >= p.start

/** The last day of a timesheet's period, and "30 Nov – 13 Dec". */
export const endOf = (sheet: { periodStart: Date; periodDays: number }) => periodEnd(periodOfSheet(sheet))
export const rangeOf = (sheet: { periodStart: Date; periodDays: number }) => periodRange(periodOfSheet(sheet))

export async function logHistory(timesheetId: string, userId: string | null, kind: string, summary: string) {
  await db.history.create({ data: { timesheetId, userId, kind, summary } })
}

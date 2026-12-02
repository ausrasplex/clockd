import "server-only"
import { db } from "@/lib/db"
import { computeWeek, fromDb, isWeekend, showHours, toDb, weekDates, type DayIn, type Mode, type WeekResult } from "@/lib/hours"
import { getSettings, rulesOf } from "@/lib/settings"

// Loading, saving and totalling timesheets. Pages and actions go through these.

const include = {
  user: { select: { id: true, name: true, email: true } },
  days: { orderBy: { date: "asc" as const }, include: { entries: { orderBy: { position: "asc" as const } } } },
}

export async function loadSheet(id: string) {
  return db.timesheet.findUnique({ where: { id }, include })
}
export type Sheet = NonNullable<Awaited<ReturnType<typeof loadSheet>>>

/** This person's timesheet for a week, started (empty, as a draft) if there isn't one yet. */
export async function sheetFor(userId: string, monday: string) {
  const found = await db.timesheet.findUnique({ where: { userId_weekStart: { userId, weekStart: toDb(monday) } }, include })
  if (found) return found
  const s = await getSettings()
  return db.timesheet.upsert({
    where: { userId_weekStart: { userId, weekStart: toDb(monday) } },
    create: { userId, weekStart: toDb(monday), mode: s.entryMode, breaks: s.breaksEnabled },
    update: {},
    include,
  })
}

export const canWorkerEdit = (s: { status: string }) => s.status === "DRAFT" || s.status === "SENT_BACK"

export function dayIns(sheet: Sheet): DayIn[] {
  return sheet.days.map((d) => ({
    date: fromDb(d.date),
    breakMin: d.breakMin,
    entries: d.entries.map((e) => ({ startMin: e.startMin, finishMin: e.finishMin, normalMin: e.normalMin, otMin: e.otMin })),
  }))
}

export async function totalsOf(sheet: Sheet): Promise<WeekResult> {
  const s = await getSettings()
  return computeWeek(sheet.mode as Mode, dayIns(sheet), rulesOf(s), sheet.breaks)
}

/** Works the totals out again and saves them on the timesheet (lists read them from there). */
export async function retotal(id: string) {
  const sheet = await loadSheet(id)
  if (!sheet) return null
  const t = await totalsOf(sheet)
  await db.timesheet.update({ where: { id }, data: { totalMin: t.totalMin, normalMin: t.normalMin, otMin: t.otMin } })
  return t
}

export type EntryInput = { jobId: string | null; jobLabel: string; startMin: number | null; finishMin: number | null; normalMin: number | null; otMin: number | null }
export type DayInput = { date: string; breakMin: number; notes: string; addons: string[]; entries: EntryInput[] }

/** Replaces one day's jobs, break, notes and add-ons. A day with nothing in it is removed. */
export async function saveDay(sheetId: string, input: DayInput) {
  const empty = !input.entries.length && !input.notes && !input.addons.length
  await db.$transaction(async (tx) => {
    const existing = await tx.day.findUnique({ where: { timesheetId_date: { timesheetId: sheetId, date: toDb(input.date) } } })
    if (empty) {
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
  { id: "meal", label: "Meal allowance" },
  { id: "leave", label: "Sick / leave" },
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
  hoursMin: number // this row's hours: the day's (after the break) when it's the only job, else the job's own time
  dayMin: number // the whole day's hours, after the break
  note: string
}

export function rowsOf(sheet: Sheet): SheetRow[] {
  const rows: SheetRow[] = []
  const hoursMode = sheet.mode === "HOURS"
  for (const d of sheet.days) {
    const date = fromDb(d.date)
    const spans = d.entries.map((e) =>
      !hoursMode
        ? (e.normalMin ?? 0) + (e.otMin ?? 0)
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
        hoursMin: split ? spans[i] : dayMin,
        dayMin,
        note: [last ? d.notes : "", dayNote].filter(Boolean).join(" · "),
      })
    })
  }
  return rows
}

export function addonsOf(sheet: Sheet) {
  return sheet.days.flatMap((d) => d.addons.map((a) => ({ date: fromDb(d.date), addon: a })))
}

export function daysWorked(sheet: Sheet) {
  return sheet.days.filter((d) => d.entries.length).length
}

export const weekDays = (monday: string) => weekDates(monday).map((date) => ({ date, weekend: isWeekend(date) }))

export async function logHistory(timesheetId: string, userId: string | null, kind: string, summary: string) {
  await db.history.create({ data: { timesheetId, userId, kind, summary } })
}

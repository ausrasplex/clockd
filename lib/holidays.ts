import "server-only"
import Holidays from "date-holidays"
import { db } from "@/lib/db"
import { getSettings, type SettingsRow } from "@/lib/settings"
import { dropLeaveDay } from "@/lib/leave"
import { addDays, fromDb, isWeekend, periodDates, toDb, today } from "@/lib/hours"
import { loadSheet, periodOfSheet, retotal } from "@/lib/timesheets"
import {
  STATE_CODES,
  appliesIn,
  cleanStates,
  guessStates,
  isState,
  looksLikeObservance,
  mergeHolidays,
  parseIcs,
  shiftWeekendHolidays,
  tidyName,
  type HolidayRow,
  type StateCode,
} from "@/lib/holidays-parse"

// Public holidays. The list (PublicHoliday) fills itself from the built-in calendar (date-holidays, per state) and
// any iCal links an admin adds, refreshed weekly; admins can add days by hand or delete them (deleted ones stay
// hidden). Each person gets the holidays for their state: on unsent timesheets each one is a row on its day,
// filling in the person's day hours (like leave), counted as normal hours toward the overtime limits.
// Jobs on a holiday are flagged as worked on a public holiday (penalty rates can come later).

const REFRESH_MS = 7 * 864e5

/** This person's state: their own, else Settings'. */
export async function stateOf(userId: string, s?: SettingsRow) {
  const [u, settings] = await Promise.all([db.user.findUnique({ where: { id: userId }, select: { state: true } }), s ?? getSettings()])
  return isState(u?.state) ? u.state : isState(settings.holidayState) ? settings.holidayState : "VIC"
}

// ---------- the list ----------

/** The built-in calendar's public holidays for these years, every state, merged into one row per day and name. */
export function builtinHolidays(years: number[]): HolidayRow[] {
  const rows: HolidayRow[] = []
  for (const st of STATE_CODES) {
    const hd = new Holidays("AU", st)
    for (const y of years) {
      for (const h of hd.getHolidays(y) || []) {
        if (h.type !== "public") continue
        const fullDay = h.end.getTime() - h.start.getTime() >= 20 * 3_600_000
        rows.push({ date: h.date.slice(0, 10), name: h.name, states: [st], fullDay })
      }
    }
  }
  return mergeHolidays(rows)
}

/**
 * Puts rows on the list. One already there (same day and name) keeps its hidden flag; the built-in calendar's own
 * rows are kept up to date with it. Returns how many were new.
 */
async function upsertRows(rows: (HolidayRow & { hidden?: boolean })[], origin: "builtin" | "ical", sourceId: string | null) {
  let added = 0
  for (const r of rows) {
    const where = { date_name: { date: toDb(r.date), name: r.name } }
    const cur = await db.publicHoliday.findUnique({ where })
    if (!cur) {
      await db.publicHoliday.create({ data: { date: toDb(r.date), name: r.name, states: r.states, fullDay: r.fullDay, origin, sourceId, hidden: !!r.hidden } })
      added++
    } else if (cur.origin === origin && cur.sourceId === sourceId) {
      await db.publicHoliday.update({ where: { id: cur.id }, data: { states: r.states, fullDay: r.fullDay } })
    }
  }
  return added
}

/** Reads an iCal link (webcal:// works too). Up to 2 MB, 15 seconds. */
export async function fetchIcs(url: string) {
  const u = url.trim().replace(/^webcal:\/\//i, "https://")
  if (!/^https?:\/\//i.test(u)) throw new Error("Use an iCal link starting with https:// (or webcal://).")
  const res = await fetch(u, { signal: AbortSignal.timeout(15_000), headers: { accept: "text/calendar, */*" }, cache: "no-store" })
  if (!res.ok) throw new Error(`The link answered ${res.status} ${res.statusText}.`)
  const text = await res.text()
  if (text.length > 2_000_000) throw new Error("That calendar is too big (over 2 MB).")
  if (!text.includes("BEGIN:VCALENDAR")) throw new Error("That link isn't an iCal calendar. In Google Calendar, use the calendar's “Secret address in iCal format”.")
  return text
}

export type PreviewRow = HolidayRow & { key: string; suggested: boolean; exists: boolean }

/**
 * What a calendar would add, for the admin to tick: from a year ago on, with states from the source's own (if set)
 * or worked out from each name. Observances (Father's Day …) start unticked.
 */
export async function previewIcs(text: string, states: StateCode[]): Promise<PreviewRow[]> {
  const from = addDays(today(), -365)
  const events = parseIcs(text).filter((e) => e.date >= from)
  const rows = events.map((e) => ({
    date: e.date,
    name: tidyName(e.name),
    states: states.length ? states : guessStates(e.name, e.description),
    fullDay: e.fullDay,
    observance: looksLikeObservance(e),
  }))
  const merged = mergeHolidays(rows)
  const observance = new Set(rows.filter((r) => r.observance).map((r) => `${r.date}|${r.name.toLowerCase()}`))
  const existing = await db.publicHoliday.findMany({ where: { date: { in: [...new Set(merged.map((r) => toDb(r.date)))] } }, select: { date: true, name: true } })
  const have = new Set(existing.map((e) => `${fromDb(e.date)}|${e.name.toLowerCase()}`))
  return merged.slice(0, 1000).map((r) => {
    const key = `${r.date}|${r.name.toLowerCase()}`
    return { ...r, key, suggested: !observance.has(key), exists: have.has(key) }
  })
}

/** Adds an iCal source: the ticked rows go on the list, the rest are kept hidden (so a refresh doesn't add them). */
export async function addIcsSource(name: string, url: string, states: StateCode[], picked: Set<string>) {
  const text = await fetchIcs(url)
  const rows = await previewIcs(text, states)
  const source = await db.holidaySource.create({ data: { name: name || "Calendar", url: url.trim(), states, syncAt: new Date(), syncNote: `${rows.length} days read` } })
  const added = await upsertRows(
    rows.map((r) => ({ ...r, hidden: !picked.has(r.key) })),
    "ical",
    source.id
  )
  return { source, added: rows.filter((r) => picked.has(r.key) && !r.exists).length, read: rows.length, stored: added }
}

/** Reads a source again: new days go on the list (ones already there, shown or hidden, are left as they are). */
async function refreshSource(id: string) {
  const src = await db.holidaySource.findUnique({ where: { id } })
  if (!src) return 0
  try {
    const rows = await previewIcs(await fetchIcs(src.url), cleanStates(src.states))
    const added = await upsertRows(
      rows.map((r) => ({ ...r, hidden: !r.suggested })),
      "ical",
      src.id
    )
    await db.holidaySource.update({ where: { id }, data: { syncAt: new Date(), syncNote: added ? `${added} new` : "Up to date" } })
    return added
  } catch (e) {
    await db.holidaySource.update({ where: { id }, data: { syncAt: new Date(), syncNote: `Couldn't read it: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300) } })
    return 0
  }
}

/** Refreshes the list from the built-in calendar (this year and next) and every iCal source. */
export async function refreshHolidays() {
  const s = await getSettings()
  const y = Number(today().slice(0, 4))
  let added = 0
  if (s.holidaysBuiltin) added += await upsertRows(builtinHolidays([y, y + 1]), "builtin", null)
  const sources = await db.holidaySource.findMany({ select: { id: true } })
  for (const src of sources) added += await refreshSource(src.id)
  await db.settings.update({ where: { id: 1 }, data: { holidaySyncAt: new Date(), holidaySyncNote: added ? `${added} new day${added === 1 ? "" : "s"}` : "Up to date" } })
  return added
}

let refreshing: Promise<unknown> | null = null
/** Refreshes when it's been a week (or never). Quietly: a failure just waits for next time. */
export async function refreshIfDue() {
  const s = await getSettings()
  if (!s.holidaysOn) return
  if (s.holidaySyncAt && Date.now() - s.holidaySyncAt.getTime() < REFRESH_MS) return
  refreshing ??= refreshHolidays()
    .catch((e) => console.warn("Public holidays not refreshed:", e instanceof Error ? e.message : e))
    .finally(() => (refreshing = null))
  await refreshing
}

/** The visible holidays in a run of dates for a state: date → { name, fullDay } (two on one day are joined). */
export async function holidaysIn(state: string, from: string, to: string) {
  const rows = await db.publicHoliday.findMany({ where: { hidden: false, date: { gte: toDb(from), lte: toDb(to) } }, orderBy: [{ date: "asc" }, { name: "asc" }] })
  const out = new Map<string, { name: string; fullDay: boolean }>()
  for (const r of rows) {
    if (!appliesIn(r.states, state)) continue
    const d = fromDb(r.date)
    const cur = out.get(d)
    out.set(d, cur ? { name: `${cur.name} / ${r.name}`, fullDay: cur.fullDay || r.fullDay } : { name: r.name, fullDay: r.fullDay })
  }
  return out
}

/**
 * The holidays a person gets in a run of dates: holidaysIn, plus (with the weekend setting on) a weekend holiday's
 * hours on the next business day, when there's no substitute day for it. Looks a few days back so a holiday on the
 * weekend just before the run still moves into it.
 */
export async function personHolidays(state: string, s: SettingsRow, from: string, to: string) {
  if (!s.holidayWeekendShift) return holidaysIn(state, from, to)
  const wide = await holidaysIn(state, addDays(from, -7), to)
  const map = new Map([...wide].filter(([d]) => d >= from))
  for (const [d, h] of shiftWeekendHolidays(wide)) if (d >= from && d <= to && !map.has(d)) map.set(d, h)
  return map
}

/** A full-day holiday on a weekday, for this person: the days leave shouldn't be taken on. */
export async function holidayDates(userId: string, from: string, to: string) {
  const s = await getSettings()
  if (!s.holidaysOn) return new Set<string>()
  const map = await personHolidays(await stateOf(userId, s), s, from, to)
  return new Set([...map].filter(([d, h]) => h.fullDay && !isWeekend(d)).map(([d]) => d))
}

// ---------- timesheets ----------

/**
 * Puts this person's public holidays on an unsent timesheet (and takes off ones that no longer apply). A full-day
 * holiday on a weekday fills in their day hours; on a weekend or part of a day it's named with no hours. Leave on a
 * holiday comes off (the holiday's hours replace it). Returns true when something changed.
 */
export async function applyHolidays(sheetId: string) {
  const sheet = await loadSheet(sheetId)
  if (!sheet || sheet.status === "SENT") return false
  const s = await getSettings()
  const dates = periodDates(periodOfSheet(sheet))
  const map = s.holidaysOn ? await personHolidays(await stateOf(sheet.userId, s), s, dates[0], dates[dates.length - 1]) : new Map()
  const u = await db.user.findUnique({ where: { id: sheet.userId }, select: { leaveDayMin: true } })
  const dayMin = u?.leaveDayMin ?? s.leaveDayMin
  const byDate = new Map(sheet.days.map((d) => [fromDb(d.date), d]))
  let changed = false
  for (const date of dates) {
    const h = map.get(date)
    const d = byDate.get(date)
    if (h) {
      const min = h.fullDay && !isWeekend(date) ? dayMin : 0
      if (min && d?.leaveRequestId) await dropLeaveDay(sheet.id, date)
      if (!d || d.holidayName !== h.name || d.holidayMin !== min) {
        await db.day.upsert({
          where: { timesheetId_date: { timesheetId: sheet.id, date: toDb(date) } },
          update: { holidayName: h.name, holidayMin: min },
          create: { timesheetId: sheet.id, date: toDb(date), breakMin: 0, addons: [], holidayName: h.name, holidayMin: min },
        })
        changed = true
      }
    } else if (d?.holidayName) {
      const empty = !d.entries.length && !d.notes && !d.addons.length && !d.leaveMin
      if (empty) await db.day.delete({ where: { id: d.id } })
      else await db.day.update({ where: { id: d.id }, data: { holidayName: "", holidayMin: 0 } })
      changed = true
    }
  }
  if (changed) await retotal(sheet.id)
  return changed
}

/** Refreshes the list if it's due, then brings this timesheet's holidays up to date. Used when a timesheet opens and before it's sent. */
export async function syncSheetHolidays(sheetId: string) {
  try {
    await refreshIfDue()
    return await applyHolidays(sheetId)
  } catch (e) {
    console.warn("Public holidays not applied:", e instanceof Error ? e.message : e)
    return false
  }
}

/** After the list, a person's state or the settings change: every unsent timesheet is brought up to date. */
export async function applyToOpenSheets(userId?: string) {
  const open = await db.timesheet.findMany({ where: { status: { not: "SENT" }, ...(userId ? { userId } : {}) }, select: { id: true } })
  let n = 0
  for (const t of open) if (await applyHolidays(t.id)) n++
  return n
}

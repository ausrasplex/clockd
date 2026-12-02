// Weeks, times and overtime. Pure functions (no database), so they're easy to test: lib/hours.test.ts.
//
// Dates are "YYYY-MM-DD" strings in the server's time zone (TZ). Times and durations are whole minutes.

export type Mode = "HOURS" | "TOTALS"

export type EntryIn = { startMin?: number | null; finishMin?: number | null; normalMin?: number | null; otMin?: number | null }
export type DayIn = { date: string; breakMin: number; entries: EntryIn[] }

export type Rules = {
  dailyMin: number | null // overtime after this many minutes in a day
  weeklyMin: number | null // … or this many in a week
  weekendAllOt: boolean // every minute on Saturday and Sunday is overtime
}

export type DayResult = { date: string; workedMin: number; normalMin: number; otMin: number }
export type WeekResult = { days: DayResult[]; totalMin: number; normalMin: number; otMin: number }

// ---------- dates ----------

const pad = (n: number) => String(n).padStart(2, "0")

function parse(d: string) {
  const [y, m, day] = d.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, day))
}
function fmt(d: Date) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

export function isDateStr(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && fmt(parse(v)) === v
}

export function addDays(d: string, n: number) {
  const x = parse(d)
  x.setUTCDate(x.getUTCDate() + n)
  return fmt(x)
}

/** 0 = Monday … 6 = Sunday */
export function weekday(d: string) {
  return (parse(d).getUTCDay() + 6) % 7
}

export function isWeekend(d: string) {
  return weekday(d) >= 5
}

/** The Monday of the week a date falls in. */
export function mondayOf(d: string) {
  return addDays(d, -weekday(d))
}

export function weekDates(monday: string) {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** Today in the server's time zone (TZ), as YYYY-MM-DD. */
export function today(now = new Date(), timeZone = process.env.TZ || "Australia/Melbourne") {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
}

/** A @db.Date value from Prisma (UTC midnight) as YYYY-MM-DD, and back. */
export const fromDb = (d: Date) => fmt(d)
export const toDb = (d: string) => parse(d)

const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const DAY_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "Mon 30" */
export function dayShort(d: string) {
  return `${DAY_SHORT[weekday(d)]} ${parse(d).getUTCDate()}`
}
/** "Thursday 3 Dec" */
export function dayLong(d: string) {
  const x = parse(d)
  return `${DAY_LONG[weekday(d)]} ${x.getUTCDate()} ${MONTH[x.getUTCMonth()]}`
}
/** "3 Dec" or "3 Dec 2026" */
export function dateShort(d: string, year = false) {
  const x = parse(d)
  return `${x.getUTCDate()} ${MONTH[x.getUTCMonth()]}${year ? ` ${x.getUTCFullYear()}` : ""}`
}
/** "30 Nov – 6 Dec" */
export function weekRange(monday: string) {
  const end = addDays(monday, 6)
  const a = parse(monday)
  const b = parse(end)
  return a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()} – ${dateShort(end)}` : `${dateShort(monday)} – ${dateShort(end)}`
}
export const weekEnding = (monday: string) => addDays(monday, 6)

// ---------- times ----------

/** "7:00" or "7.00" or "700" or "7" → 420. Returns null for anything that isn't a time of day. */
export function parseTime(v: string): number | null {
  const s = v.trim().toLowerCase().replace(/\s+/g, "")
  const m = s.match(/^(\d{1,2})(?:[:.]?(\d{2}))?(am|pm)?$/)
  if (!m) return null
  let h = Number(m[1])
  const min = m[2] ? Number(m[2]) : 0
  if (min > 59) return null
  if (m[3]) {
    if (h < 1 || h > 12) return null
    if (m[3] === "pm" && h !== 12) h += 12
    if (m[3] === "am" && h === 12) h = 0
  }
  if (h > 24 || (h === 24 && min > 0)) return null
  return h * 60 + min
}

/** 420 → "7:00" */
export function showTime(min: number | null | undefined) {
  if (min == null) return ""
  const m = ((min % 1440) + 1440) % 1440
  return `${Math.floor(m / 60)}:${pad(m % 60)}`
}

/** "7.5" or "7:30" or "7h 30m" → 450 minutes. Hours as typed by a person. */
export function parseHours(v: string): number | null {
  const s = v.trim().toLowerCase()
  if (!s) return 0
  let m = s.match(/^(\d+(?:\.\d+)?)\s*h?$/)
  if (m) return Math.round(Number(m[1]) * 60)
  m = s.match(/^(\d+):(\d{2})$/)
  if (m && Number(m[2]) < 60) return Number(m[1]) * 60 + Number(m[2])
  m = s.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?$/)
  if (m && (m[1] || m[2])) return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)
  return null
}

/** 450 → "7.5" (hours, up to 2 decimals, no trailing zeros past one) */
export function showHours(min: number) {
  const h = Math.round((min / 60) * 100) / 100
  return Number.isInteger(h) ? h.toFixed(1) : String(h)
}
/** 450 → "7.5h" */
export const hoursLabel = (min: number) => `${showHours(min)}h`

/** 30 → "30 min", 90 → "1h 30m" */
export function showBreak(min: number) {
  if (min < 60) return `${min} min`
  return min % 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min / 60}h`
}

/** Minutes between a start and a finish. A finish before the start runs past midnight. */
export function span(start: number, finish: number) {
  return finish >= start ? finish - start : finish + 1440 - start
}

// ---------- overtime ----------

/** Worked minutes for one day in HOURS mode: the jobs' spans less the break (never below zero). */
export function dayWorked(day: DayIn, breaks: boolean) {
  const sum = day.entries.reduce((t, e) => (e.startMin != null && e.finishMin != null ? t + span(e.startMin, e.finishMin) : t), 0)
  return Math.max(0, sum - (breaks ? day.breakMin : 0))
}

/**
 * Totals for a week. TOTALS mode adds up what people typed. HOURS mode works out overtime from the rules:
 * with a daily limit, a weekly limit, or both (whichever gives more overtime); weekend days can be all overtime.
 */
export function computeWeek(mode: Mode, days: DayIn[], rules: Rules, breaks: boolean): WeekResult {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))

  if (mode === "TOTALS") {
    const out = sorted.map((d) => {
      const normalMin = d.entries.reduce((t, e) => t + (e.normalMin ?? 0), 0)
      const otMin = d.entries.reduce((t, e) => t + (e.otMin ?? 0), 0)
      return { date: d.date, workedMin: normalMin + otMin, normalMin, otMin }
    })
    return sum(out)
  }

  const worked = sorted.map((d) => ({ date: d.date, workedMin: dayWorked(d, breaks) }))
  const weekendOt = (d: { date: string; workedMin: number }) => (rules.weekendAllOt && isWeekend(d.date) ? d.workedMin : 0)

  // by the day: past the daily limit (and weekend days, if set)
  const byDay = worked.map((d) => {
    const w = weekendOt(d)
    const ot = w || (rules.dailyMin != null ? Math.max(0, d.workedMin - rules.dailyMin) : 0)
    return { ...d, otMin: ot }
  })

  // by the week: past the weekly limit, counted from the last day back (and weekend days, if set)
  let left = 0
  if (rules.weeklyMin != null) {
    const ordinary = worked.reduce((t, d) => t + (weekendOt(d) ? 0 : d.workedMin), 0)
    left = Math.max(0, ordinary - rules.weeklyMin)
  }
  const byWeek = worked.map((d) => ({ ...d, otMin: weekendOt(d) }))
  for (let i = byWeek.length - 1; i >= 0 && left > 0; i--) {
    if (weekendOt(byWeek[i])) continue
    const take = Math.min(left, byWeek[i].workedMin)
    byWeek[i].otMin += take
    left -= take
  }

  const total = (xs: { otMin: number }[]) => xs.reduce((t, d) => t + d.otMin, 0)
  const pick = rules.weeklyMin == null ? byDay : rules.dailyMin == null ? byWeek : total(byWeek) > total(byDay) ? byWeek : byDay
  return sum(pick.map((d) => ({ date: d.date, workedMin: d.workedMin, otMin: d.otMin, normalMin: d.workedMin - d.otMin })))
}

function sum(days: DayResult[]): WeekResult {
  return {
    days,
    totalMin: days.reduce((t, d) => t + d.workedMin, 0),
    normalMin: days.reduce((t, d) => t + d.normalMin, 0),
    otMin: days.reduce((t, d) => t + d.otMin, 0),
  }
}

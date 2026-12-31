// Weeks, times and overtime. Pure functions (no database), so they're easy to test: lib/hours.test.ts.
//
// Dates are "YYYY-MM-DD" strings in the server's time zone (TZ). Times and durations are whole minutes.

export type Mode = "HOURS" | "TOTALS"

/** A job's hours. HOURS mode: start and finish. TOTALS mode: normal and overtime (with split overtime, otMin is 1.5× and ot2Min 2×). */
export type EntryIn = { startMin?: number | null; finishMin?: number | null; normalMin?: number | null; otMin?: number | null; ot2Min?: number | null }
/** holidayMin: a public holiday's paid hours that day. They're normal hours that count toward the overtime limits, but never become overtime themselves. */
export type DayIn = { date: string; breakMin: number; entries: EntryIn[]; holidayMin?: number }

export type Rules = {
  dailyMin: number | null // overtime after this many minutes in a day
  weeklyMin: number | null // … or this many in a week (each week of a fortnight on its own)
  fortnightMin?: number | null // … or this many across a fortnight (fortnightly timesheets only)
  weekendAllOt: boolean // every minute on Saturday and Sunday is overtime
  /** Split overtime into time and a half and double time: each day's first tier1Min of overtime at 1.5×, the rest at 2×; with sundayDouble, all of Sunday is 2×. */
  split?: { tier1Min: number; sundayDouble: boolean } | null
}

/** otMin is all overtime; ot15Min and ot2Min are its split (with split overtime off, it's all in ot15Min). normalMin includes holidayMin. */
export type DayResult = { date: string; workedMin: number; holidayMin: number; normalMin: number; otMin: number; ot15Min: number; ot2Min: number }
/** totalMin is worked plus public holiday hours. Leave is kept out (it never counts toward overtime); for a total to show, use paidMin. */
export type WeekResult = { days: DayResult[]; totalMin: number; normalMin: number; otMin: number; ot15Min: number; ot2Min: number }

/** The total to show people: worked, public holiday and paid leave hours. unpaidMin is the part of leaveMin that is unpaid. Overtime is worked out before leave is added. */
export const paidMin = (t: { totalMin: number; leaveMin: number; unpaidMin: number }) => t.totalMin + t.leaveMin - t.unpaidMin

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

// ---------- periods ----------

/** A timesheet's period: it starts on a Monday and runs 7 days (a week) or 14 (a fortnight). */
export type Period = { start: string; days: number }

/**
 * The period a date falls in. Weekly: its Monday. Fortnightly: counted in fortnights from the anchor (a Monday);
 * dates before the anchor stay weekly, so switching to fortnightly doesn't cut into weeks already started.
 */
export function periodFor(date: string, periodDays: number, anchor: string | null): Period {
  const monday = mondayOf(date)
  if (periodDays !== 14 || !anchor) return { start: monday, days: 7 }
  const a = mondayOf(anchor)
  if (monday < a) return { start: monday, days: 7 }
  const weeks = Math.round((parse(monday).getTime() - parse(a).getTime()) / (7 * 864e5))
  return { start: addDays(a, (weeks - (weeks % 2)) * 7), days: 14 }
}

export const periodDates = (p: Period) => Array.from({ length: p.days }, (_, i) => addDays(p.start, i))
export const periodEnd = (p: Period) => addDays(p.start, p.days - 1)
export const periodWord = (days: number) => (days === 14 ? "fortnight" : "week")
/** "30 Nov – 13 Dec" */
export const periodRange = (p: Period) => {
  const end = periodEnd(p)
  const a = parse(p.start)
  const b = parse(end)
  return a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()} – ${dateShort(end)}` : `${dateShort(p.start)} – ${dateShort(end)}`
}

/** Today in the server's time zone (TZ), as YYYY-MM-DD. */
export function today(now = new Date(), timeZone = process.env.TZ || "Australia/Melbourne") {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
}

/** The moment a local date and time (in the server's time zone) happens, in UTC. */
export function zonedToUtc(date: string, minute: number, timeZone = process.env.TZ || "Australia/Melbourne") {
  const [y, m, d] = date.split("-").map(Number)
  const guess = Date.UTC(y, m - 1, d, Math.floor(minute / 60), minute % 60)
  // the zone's offset at that moment; twice, in case the guess lands across a daylight-saving change
  const offset = (at: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
        .formatToParts(new Date(at))
        .map((x) => [x.type, x.value])
    )
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute)) - at
  }
  let utc = guess - offset(guess)
  utc = guess - offset(utc)
  return new Date(utc)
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
export const weekRange = (monday: string) => periodRange({ start: monday, days: 7 })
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
 * Totals for a period. TOTALS mode adds up what people typed. HOURS mode works out overtime from the rules:
 * a daily limit, a weekly limit (each week on its own) and, for fortnights, a fortnightly limit. With more than one,
 * whichever gives the most overtime wins. Weekend days can be all overtime.
 */
export function computePeriod(mode: Mode, days: DayIn[], rules: Rules, breaks: boolean): WeekResult {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))

  if (mode === "TOTALS") {
    const out = sorted.map((d) => {
      const normalMin = d.entries.reduce((t, e) => t + (e.normalMin ?? 0), 0)
      const ot15Min = d.entries.reduce((t, e) => t + (e.otMin ?? 0), 0)
      const ot2Min = rules.split ? d.entries.reduce((t, e) => t + (e.ot2Min ?? 0), 0) : 0
      const holidayMin = d.holidayMin ?? 0
      return { date: d.date, workedMin: normalMin + ot15Min + ot2Min, holidayMin, normalMin: normalMin + holidayMin, otMin: ot15Min + ot2Min, ot15Min, ot2Min }
    })
    return sum(out)
  }

  const worked = sorted.map((d) => ({ date: d.date, workedMin: dayWorked(d, breaks), holidayMin: d.holidayMin ?? 0 }))
  const weekendOt = (d: { date: string; workedMin: number }) => (rules.weekendAllOt && isWeekend(d.date) ? d.workedMin : 0)
  const base = () => worked.map((d) => ({ ...d, otMin: weekendOt(d) }))

  /** Overtime past a limit across a group of days, counted from the last day back. */
  function overLimit(out: ReturnType<typeof base>, idx: number[], limit: number) {
    const ordinary = idx.reduce((t, i) => t + (out[i].otMin ? 0 : out[i].workedMin) + out[i].holidayMin, 0)
    let left = Math.max(0, ordinary - limit)
    for (let k = idx.length - 1; k >= 0 && left > 0; k--) {
      const d = out[idx[k]]
      if (d.otMin) continue // weekend overtime already
      const take = Math.min(left, d.workedMin)
      d.otMin += take
      left -= take
    }
    return out
  }

  const options: ReturnType<typeof base>[] = []
  if (rules.dailyMin != null) {
    options.push(worked.map((d) => ({ ...d, otMin: weekendOt(d) || Math.min(d.workedMin, Math.max(0, d.workedMin + d.holidayMin - rules.dailyMin!)) })))
  }
  if (rules.weeklyMin != null) {
    const out = base()
    const weeks = new Map<string, number[]>()
    worked.forEach((d, i) => weeks.set(mondayOf(d.date), [...(weeks.get(mondayOf(d.date)) ?? []), i]))
    for (const idx of weeks.values()) overLimit(out, idx, rules.weeklyMin)
    options.push(out)
  }
  if (rules.fortnightMin != null) options.push(overLimit(base(), worked.map((_, i) => i), rules.fortnightMin))
  if (!options.length) options.push(base())

  const total = (xs: { otMin: number }[]) => xs.reduce((t, d) => t + d.otMin, 0)
  // the most overtime wins; on a tie, the earlier option (daily, then weekly, then fortnightly)
  const pick = options.reduce((best, o) => (total(o) > total(best) ? o : best))
  return sum(
    pick.map((d) => {
      let otMin = d.otMin
      let ot2Min = 0
      if (rules.split) {
        if (rules.split.sundayDouble && weekday(d.date) === 6) {
          otMin = ot2Min = d.workedMin // all of Sunday at double time
        } else {
          ot2Min = Math.max(0, otMin - rules.split.tier1Min)
        }
      }
      return { date: d.date, workedMin: d.workedMin, holidayMin: d.holidayMin, normalMin: d.workedMin - otMin + d.holidayMin, otMin, ot15Min: otMin - ot2Min, ot2Min }
    })
  )
}


function sum(days: DayResult[]): WeekResult {
  return {
    days,
    totalMin: days.reduce((t, d) => t + d.workedMin + d.holidayMin, 0),
    normalMin: days.reduce((t, d) => t + d.normalMin, 0),
    otMin: days.reduce((t, d) => t + d.otMin, 0),
    ot15Min: days.reduce((t, d) => t + d.ot15Min, 0),
    ot2Min: days.reduce((t, d) => t + d.ot2Min, 0),
  }
}

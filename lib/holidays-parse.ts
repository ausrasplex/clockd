// Public holidays: the states, reading an iCal (.ics) file, and working out which state a holiday is for.
// Pure (no database), so it's tested: lib/holidays-parse.test.ts.
import { addDays, dateShort, dayShort, isDateStr, isWeekend } from "./hours.ts"

export const STATES = [
  { code: "ACT", name: "Australian Capital Territory" },
  { code: "NSW", name: "New South Wales" },
  { code: "NT", name: "Northern Territory" },
  { code: "QLD", name: "Queensland" },
  { code: "SA", name: "South Australia" },
  { code: "TAS", name: "Tasmania" },
  { code: "VIC", name: "Victoria" },
  { code: "WA", name: "Western Australia" },
] as const
export type StateCode = (typeof STATES)[number]["code"]
export const STATE_CODES = STATES.map((s) => s.code) as StateCode[]
export const isState = (v: unknown): v is StateCode => typeof v === "string" && (STATE_CODES as string[]).includes(v)
export const cleanStates = (xs: unknown[]): StateCode[] => STATE_CODES.filter((c) => xs.includes(c))

/** "VIC", "VIC, NSW" or "All states" */
export const statesLabel = (states: string[]) => (!states.length || states.length >= STATE_CODES.length ? "All states" : cleanStates(states).join(", "))

/** Does a holiday for these states (none: every state) apply in this one? */
export const appliesIn = (states: string[], state: string) => !states.length || states.includes(state)

export type IcsEvent = { date: string; name: string; description: string; fullDay: boolean }

/** Reads the events of an iCal file: each all-day date it covers (a multi-day event is one per day), with its name. */
export function parseIcs(text: string): IcsEvent[] {
  // lines folded onto the next with a leading space or tab are joined back up
  const lines = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n")
  const out: IcsEvent[] = []
  let ev: Record<string, { params: string; value: string }> | null = null
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") ev = {}
    else if (line === "END:VEVENT") {
      if (ev) out.push(...eventDays(ev))
      ev = null
    } else if (ev) {
      const m = line.match(/^([A-Z-]+)((?:;[^:]*)?):(.*)$/)
      if (m && !(m[1] in ev)) ev[m[1]] = { params: m[2], value: m[3] }
    }
  }
  return out
}

function eventDays(ev: Record<string, { params: string; value: string }>): IcsEvent[] {
  if (ev.STATUS?.value === "CANCELLED") return []
  const name = unescape(ev.SUMMARY?.value ?? "").trim()
  const start = ev.DTSTART
  if (!name || !start) return []
  const date = icsDate(start.value)
  if (!date) return []
  const allDay = /VALUE=DATE(?!-)/.test(start.params) || /^\d{8}$/.test(start.value)
  let last = date
  if (allDay && ev.DTEND) {
    const end = icsDate(ev.DTEND.value) // all-day ends are the day after
    if (end && end > date) last = addDays(end, -1)
  }
  const description = unescape(ev.DESCRIPTION?.value ?? "")
  const days: IcsEvent[] = []
  for (let d = date; d <= last && days.length < 14; d = addDays(d, 1)) days.push({ date: d, name, description, fullDay: allDay })
  return days
}

function icsDate(v: string) {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})/)
  const d = m ? `${m[1]}-${m[2]}-${m[3]}` : ""
  return isDateStr(d) ? d : null
}

const unescape = (s: string) => s.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1")

/**
 * The states a holiday's name or description mentions ("Melbourne Cup (Victoria)", "Labour Day (WA)",
 * "Public holiday in New South Wales"). None mentioned: [] (every state). Longer names first, so "South Australia"
 * isn't read as two.
 */
export function guessStates(name: string, description = ""): StateCode[] {
  let text = ` ${name} ${description} `
  const found = new Set<StateCode>()
  for (const s of [...STATES].sort((a, b) => b.name.length - a.name.length)) {
    const re = new RegExp(s.name.replace(/ /g, "\\s+"), "gi")
    if (re.test(text)) {
      found.add(s.code)
      text = text.replace(re, " ")
    }
  }
  for (const s of STATES) if (new RegExp(`(^|[^A-Za-z])${s.code}([^A-Za-z]|$)`).test(text)) found.add(s.code)
  return found.size >= STATE_CODES.length ? [] : STATE_CODES.filter((c) => found.has(c))
}

/** The name without the state in brackets: "Melbourne Cup (Victoria)" → "Melbourne Cup". */
export function tidyName(name: string) {
  const states = STATES.flatMap((s) => [s.name, s.code]).join("|")
  const cleaned = name
    .replace(new RegExp(`\\s*\\((?:(?:${states})(?:\\s*(?:,|and|&|/)\\s*)?)+\\)`, "gi"), "")
    .replace(/\s+/g, " ")
    .trim()
  return (cleaned || name.trim()).slice(0, 120)
}

/** An observance (Valentine's Day, Father's Day …) rather than a day off: Google's holiday calendars say so in the description. */
export const looksLikeObservance = (e: Pick<IcsEvent, "description">) => /observance/i.test(e.description) && !/public holiday/i.test(e.description)

export type HolidayRow = { date: string; name: string; states: StateCode[]; fullDay: boolean }

/**
 * One row per date and name, with the states added together (the same holiday read once per state). A holiday in
 * every state is for "every state" ([]).
 */
export function mergeHolidays(rows: HolidayRow[]): HolidayRow[] {
  const by = new Map<string, HolidayRow & { all: boolean }>()
  for (const r of rows) {
    const k = `${r.date}|${r.name.toLowerCase()}`
    const cur = by.get(k)
    if (!cur) by.set(k, { ...r, states: [...r.states], all: !r.states.length })
    else {
      cur.all ||= !r.states.length
      cur.states = cleanStates([...cur.states, ...r.states])
      cur.fullDay &&= r.fullDay
    }
  }
  return [...by.values()]
    .map(({ all, ...r }) => ({ ...r, states: all || r.states.length >= STATE_CODES.length ? [] : r.states }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
}

export type DayHoliday = { name: string; fullDay: boolean }

/** "Christmas Day (substitute day)" → "christmas day": what a substitute is standing in for. */
const baseName = (name: string) =>
  name
    .toLowerCase()
    .replace(/\((?:substitute|additional|observed)[^)]*\)|\b(?:substitute|additional|observed)(?: day| holiday)?\b/g, "")
    .replace(/[^a-z]+/g, " ")
    .trim()

/**
 * Public holidays that fall on a Saturday or Sunday, moved to the next business day (a weekday with no full-day
 * holiday, or one moved there already): Christmas on Saturday → Monday, Boxing Day on Sunday → Tuesday. Skipped when
 * the list already has a substitute day for it, so it's never paid twice. Takes date → holiday (as holidaysIn gives
 * it, covering a few days before the period so a weekend just before it is seen); gives target date → holiday.
 */
export function shiftWeekendHolidays(map: Map<string, DayHoliday>): Map<string, DayHoliday> {
  const out = new Map<string, DayHoliday>()
  const subs = new Set([...map].flatMap(([, h]) => h.name.split(" / ").filter((n) => /substitute|additional|observed/i.test(n)).map(baseName)))
  for (const [date, h] of [...map].sort(([a], [b]) => a.localeCompare(b))) {
    if (!h.fullDay || !isWeekend(date)) continue
    // a holiday on a weekend with its own substitute day on the list is already looked after
    const names = h.name.split(" / ").filter((n) => !subs.has(baseName(n)))
    if (!names.length) continue
    let t = addDays(date, 1)
    while (isWeekend(t) || map.get(t)?.fullDay || out.has(t)) t = addDays(t, 1)
    out.set(t, { name: `${names.join(" / ")} (from ${dayShort(date).split(" ")[0]} ${dateShort(date)})`, fullDay: true })
  }
  return out
}

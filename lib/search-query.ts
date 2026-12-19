// Reading a timesheet search: a date (or a span of dates) and the words left over.
// "collins 17/12" → 17 Dec (the most recent one) + "collins"; "last month annual" → last month + "annual".
// Pure, so it's tested on its own (lib/search-query.test.ts) and shared by the pages and the suggestions.

import { addDays, dateShort, isDateStr, mondayOf } from "./hours.ts"

export type DateSpan = { from: string; to: string; label: string }
/** span: the date found, and spanText how it was written; words: the rest, to look for. */
export type Query = { span: DateSpan | null; spanText: string; words: string[]; text: string }

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const MONTH_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
const ORD = "(?:st|nd|rd|th)?"

const pad = (n: number) => String(n).padStart(2, "0")
const monthOf = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase())
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
const fullYear = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y))

/** How to read a date with no year: "past", the most recent (timesheets, claims); "near", the closest either way (leave, often booked ahead). */
export type Lean = "past" | "near"
let lean: Lean = "past"

const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000
/** A day and month with no year: the most recent one, or with "near" whichever of last, this or next year is closest. */
function recent(m: number, d: number, today: string) {
  const y = Number(today.slice(0, 4))
  if (lean === "near") return [y - 1, y, y + 1].map((yy) => ymd(yy, m, d)).sort((a, b) => daysApart(a, today) - daysApart(b, today))[0]
  const s = ymd(y, m, d)
  return s <= today ? s : ymd(y - 1, m, d)
}
const day = (s: string): DateSpan | null => (isDateStr(s) ? { from: s, to: s, label: dateShort(s, true) } : null)
const month = (y: number, m: number): DateSpan => ({ from: ymd(y, m, 1), to: ymd(y, m, lastDay(y, m)), label: `${MONTH_LONG[m]} ${y}` })

/** Tries each way of writing a date, in turn; the first that matches wins and is taken out of the text. */
const READERS: { re: RegExp; read: (m: RegExpMatchArray, today: string) => DateSpan | null }[] = [
  { re: /\btoday\b/i, read: (_, t) => ({ ...day(t)!, label: "Today" }) },
  { re: /\byesterday\b/i, read: (_, t) => ({ ...day(addDays(t, -1))!, label: "Yesterday" }) },
  { re: /\b(this|last)\s+week\b/i, read: (m, t) => {
      const mon = addDays(mondayOf(t), m[1].toLowerCase() === "last" ? -7 : 0)
      return { from: mon, to: addDays(mon, 6), label: `${m[1].toLowerCase() === "last" ? "Last" : "This"} week (${dateShort(mon)} – ${dateShort(addDays(mon, 6))})` }
    } },
  { re: /\b(this|last)\s+month\b/i, read: (m, t) => {
      let y = Number(t.slice(0, 4))
      let mo = Number(t.slice(5, 7)) - 1
      if (m[1].toLowerCase() === "last") [y, mo] = mo ? [y, mo - 1] : [y - 1, 11]
      return month(y, mo)
    } },
  // 2026-12-17
  { re: /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, read: (m) => day(ymd(+m[1], +m[2] - 1, +m[3])) },
  // 17/12, 17/12/26, 17.12.2026 (day first, as in Australia)
  { re: /(?<![\w/.-])(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2}|\d{4}))?(?![\w/.-])/, read: (m, t) => {
      const d = +m[1]
      const mo = +m[2] - 1
      if (mo < 0 || mo > 11 || d < 1 || d > 31) return null
      return day(m[3] ? ymd(fullYear(m[3]), mo, d) : recent(mo, d, t))
    } },
  // 17 Dec, 17th December 2026
  { re: new RegExp(`\\b(\\d{1,2})${ORD}\\s+(?:of\\s+)?${MONTH_RE}(?:,?\\s+(\\d{4}))?\\b`, "i"), read: (m, t) => {
      const mo = monthOf(m[2])
      return day(m[3] ? ymd(+m[3], mo, +m[1]) : recent(mo, +m[1], t))
    } },
  // Dec 17, December 17th 2026
  { re: new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2})${ORD}(?:,?\\s+(\\d{4}))?\\b`, "i"), read: (m, t) => {
      const mo = monthOf(m[1])
      return day(m[3] ? ymd(+m[3], mo, +m[2]) : recent(mo, +m[2], t))
    } },
  // Dec 2026 (a month and a year; after the day readers, so "17 Dec 2026" stays a day)
  { re: new RegExp(`\\b${MONTH_RE}\\s+(\\d{4})\\b`, "i"), read: (m) => month(+m[2], monthOf(m[1])) },
  // December (the most recent one)
  { re: new RegExp(`\\b${MONTH_RE}\\b`, "i"), read: (m, t) => {
      const mo = monthOf(m[1])
      const y = Number(t.slice(0, 4))
      const cur = Number(t.slice(5, 7)) - 1
      if (lean === "near") {
        // the closest: this year's, or next/last year's when that's nearer (January, asked in December, is next month)
        const diff = mo - cur
        return month(diff < -6 ? y + 1 : diff > 6 ? y - 1 : y, mo)
      }
      return month(mo <= cur ? y : y - 1, mo)
    } },
]

/** The search split into a date span (if any) and the words to look for. `today` is YYYY-MM-DD. */
export function readQuery(q: string, today: string, how: Lean = "past"): Query {
  lean = how
  // "quoted words" are looked for together, as one phrase (picking a site from the suggestions does this)
  const phrases: string[] = []
  let rest = q.slice(0, 160).replace(/["“”]([^"“”]+)["“”]/g, (_, p: string) => {
    const t = p.replace(/\s+/g, " ").trim()
    if (t) phrases.push(t)
    return " "
  })
  let span: DateSpan | null = null
  let spanText = ""
  for (const r of READERS) {
    const m = rest.match(r.re)
    if (!m) continue
    const s = r.read(m, today)
    if (!s) continue
    span = s
    spanText = m[0].trim()
    rest = rest.slice(0, m.index) + " " + rest.slice(m.index! + m[0].length)
    break
  }
  const words = rest
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter((w) => w.length >= 2 || /\d/.test(w))
  const all = [...phrases, ...words].slice(0, 6)
  return { span, spanText, words: all, text: all.join(" ") }
}

/** Whether a period (first day, number of days) shares any day with the span. */
export const spanTouches = (start: string, days: number, span: DateSpan) => start <= span.to && addDays(start, days - 1) >= span.from

/** "18 Collins St" with the searched words marked: pieces to show, `hit` true where a word matched. */
export function marked(text: string, words: string[]): { s: string; hit: boolean }[] {
  if (!words.length) return [{ s: text, hit: false }]
  // longest first, so a phrase is marked whole rather than its first word
  const sorted = [...words].sort((a, b) => b.length - a.length)
  const re = new RegExp(`(${sorted.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi")
  return text
    .split(re)
    .filter(Boolean)
    .map((s) => ({ s, hit: words.some((w) => w.toLowerCase() === s.toLowerCase()) }))
}

/** Whether every word appears somewhere in these texts (each word may be in a different one). */
export const allWordsIn = (texts: string[], words: string[]) => {
  const all = texts.join("\n").toLowerCase()
  return words.every((w) => all.includes(w.toLowerCase()))
}
export const anyWordIn = (text: string, words: string[]) => words.some((w) => text.toLowerCase().includes(w.toLowerCase()))

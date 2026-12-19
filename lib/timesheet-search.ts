import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import { addDays, dateShort, dayShort, fromDb, toDb } from "@/lib/hours"
import { allWordsIn, anyWordIn, spanTouches, type Query } from "@/lib/search-query"

// Searching timesheets by date, site/job, person, leave, public holiday or day notes. readQuery (lib/search-query)
// splits the search; this turns it into a database filter, a precise check, and the lines that show why each one
// matched. Used by My Timesheets, All Timesheets and the search suggestions.

/** What a matching timesheet needs loaded to check and explain the match. */
export const SEARCH_DAYS = {
  orderBy: { date: "asc" },
  select: {
    date: true,
    notes: true,
    holidayName: true,
    leaveMin: true,
    leaveType: { select: { name: true } },
    entries: { orderBy: { position: "asc" }, select: { jobLabel: true } },
  },
} satisfies Prisma.Timesheet$daysArgs

type SearchDay = Prisma.DayGetPayload<{ select: (typeof SEARCH_DAYS)["select"] }>
type Sheet = { periodStart: Date; periodDays: number; days: SearchDay[]; user?: { name: string } }

const ci = (v: string) => ({ contains: v, mode: "insensitive" as const })

/**
 * The database side: each word somewhere in the timesheet (a job or site, a day's notes, a leave type, a public
 * holiday, or with `people` the person's name), and for a date, timesheets near it (checked exactly by `matches`).
 */
export function searchWhere(q: Query, { people }: { people: boolean }): Prisma.TimesheetWhereInput {
  const and: Prisma.TimesheetWhereInput[] = q.words.map((w) => ({
    OR: [
      ...(people ? [{ user: { name: ci(w) } }] : []),
      { days: { some: { entries: { some: { jobLabel: ci(w) } } } } },
      { days: { some: { notes: ci(w) } } },
      { days: { some: { holidayName: ci(w) } } },
      { days: { some: { leaveMin: { gt: 0 }, leaveType: { name: ci(w) } } } },
    ],
  }))
  if (q.span) and.push({ periodStart: { gte: toDb(addDays(q.span.from, -13)), lte: toDb(q.span.to) } })
  return and.length ? { AND: and } : {}
}

/** The texts a day can be found by. */
const textsOf = (d: SearchDay) => [...d.entries.map((e) => e.jobLabel).filter(Boolean), ...(d.leaveMin && d.leaveType ? [d.leaveType.name] : []), ...(d.holidayName ? [d.holidayName] : []), ...(d.notes ? [d.notes] : [])]

/**
 * The exact check after the database filter: the period touches the date, and every word is in it somewhere. With
 * a date too, the words must be on days in it ("collins december": Collins in December), apart from the person.
 */
export function matches(sheet: Sheet, q: Query) {
  const span = q.span
  if (span && !spanTouches(fromDb(sheet.periodStart), sheet.periodDays, span)) return false
  const days = span ? sheet.days.filter((d) => fromDb(d.date) >= span.from && fromDb(d.date) <= span.to) : sheet.days
  return allWordsIn([...days.flatMap(textsOf), sheet.user?.name ?? ""], q.words)
}

export type MatchLine = { date: string; day: string; items: string[] }

/**
 * Why a timesheet matched, a line per day: "Thu 17 Dec · 18 Collins St fit-out". With words, each day's items that
 * contain one (in the date's span, if there's a date); with only a date, everything entered on the days in it.
 */
export function matchLines(sheet: Sheet, q: Query): MatchLine[] {
  if (!q.span && !q.words.length) return []
  const out: MatchLine[] = []
  for (const d of sheet.days) {
    const date = fromDb(d.date)
    if (q.span && (date < q.span.from || date > q.span.to)) continue
    const texts = textsOf(d)
    const items = q.words.length ? texts.filter((t) => anyWordIn(t, q.words)) : texts
    if (!items.length) continue
    // notes can be long: the part around the first match
    out.push({ date, day: `${dayShort(date)} ${dateShort(date).split(" ")[1]}`, items: [...new Set(items.map((t) => (t === d.notes ? around(t, q.words) : t)))] })
  }
  return out
}

/** A long note cut down to the words around the first match. */
function around(note: string, words: string[]) {
  const flat = note.replace(/\s+/g, " ").trim()
  if (flat.length <= 60) return `“${flat}”`
  const at = Math.max(0, ...words.map((w) => flat.toLowerCase().indexOf(w.toLowerCase())).filter((i) => i >= 0).slice(0, 1))
  const from = Math.max(0, at - 20)
  return `“${from ? "…" : ""}${flat.slice(from, from + 56).trim()}${from + 56 < flat.length ? "…" : ""}”`
}

import "server-only"
import { db } from "@/lib/db"
import { addDays, fromDb, hoursLabel, periodEnd, periodRange, today, toDb, zonedToUtc, type Period, paidMin } from "@/lib/hours"
import { appUrl } from "@/lib/mail"
import { getSettings, periodOf, type SettingsRow } from "@/lib/settings"
import { periodNoun, periodOfSheet } from "@/lib/timesheets"
import { personHolidays, stateOf } from "@/lib/holidays"

// The calendar link (RFC 5545). Each person subscribes to /api/ical/<token>.ics in their calendar app and gets a
// "Timesheet due" event, with an alert, for each of their periods; once sent it reads "Timesheet sent ✓". Admins
// also get one "Timesheets: 3 of 5 in" event per period, listing who hasn't sent.
//
// Calendar apps re-read the link every so often (Apple: as set; Google: every several hours), so changes show up then.
// Apple Calendar and Outlook use the alert in the link; Google Calendar ignores it (people set their own alert there).

const BACK_DAYS = 56 // about two months of past periods
const AHEAD_DAYS = 42 // and six weeks ahead

/** When a period's timesheet is due: days from its last day, at the set time. */
export function dueAt(p: Period, s: Pick<SettingsRow, "dueOffsetDays" | "dueMinute">) {
  return zonedToUtc(addDays(periodEnd(p), s.dueOffsetDays), s.dueMinute)
}

// ---------- the file ----------

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
const text = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n")

/** Lines longer than 75 bytes are folded onto the next line, starting with a space (never splitting a character). */
function fold(line: string) {
  const out: string[] = []
  let cur = ""
  let bytes = 0
  for (const ch of line) {
    const n = Buffer.byteLength(ch)
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur)
      cur = ""
      bytes = 0
    }
    cur += ch
    bytes += n
  }
  out.push(cur)
  return out.join("\r\n ")
}

/** allDay: a whole-day event on this date (a public holiday) instead of start and minutes. */
type Event = { uid: string; start: Date; minutes: number; summary: string; description: string; url: string; alarmMin: number | null; allDay?: string }

const icsDay = (d: string) => d.replace(/-/g, "")

function vevent(e: Event, now: Date) {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `DTSTAMP:${stamp(now)}`,
    ...(e.allDay
      ? [`DTSTART;VALUE=DATE:${icsDay(e.allDay)}`, `DTEND;VALUE=DATE:${icsDay(addDays(e.allDay, 1))}`]
      : [`DTSTART:${stamp(e.start)}`, `DTEND:${stamp(new Date(e.start.getTime() + e.minutes * 60_000))}`]),
    `SUMMARY:${text(e.summary)}`,
    `DESCRIPTION:${text(e.description)}`,
    `URL:${e.url}`,
    "TRANSP:TRANSPARENT", // doesn't show as busy
  ]
  if (e.alarmMin != null) {
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(e.summary)}`, `TRIGGER:-PT${e.alarmMin}M`, "END:VALARM")
  }
  lines.push("END:VEVENT")
  return lines
}

/** The whole calendar for one person (and, for anyone who can see all timesheets, everyone's progress). */
export async function feedFor(user: { id: string; name: string; createdAt: Date; seesAll: boolean }) {
  const s = await getSettings()
  const now = new Date()
  const day = today()
  // from when they joined (nothing was due before that), at most two months back
  const joined = today(user.createdAt)
  const from = joined > addDays(day, -BACK_DAYS) ? joined : addDays(day, -BACK_DAYS)
  const to = addDays(day, AHEAD_DAYS)
  const base = appUrl()

  // the person's own timesheets in the window; periods with none yet follow the settings
  const mine = await db.timesheet.findMany({
    where: { userId: user.id, periodStart: { gte: toDb(addDays(from, -13)), lte: toDb(to) } },
    orderBy: { periodStart: "asc" },
  })
  const periods: { p: Period; sheet?: (typeof mine)[number] }[] = []
  for (let d = from; d <= to; ) {
    const sheet = mine.find((t) => fromDb(t.periodStart) <= d && d <= periodEnd(periodOfSheet(t)))
    const p = sheet ? periodOfSheet(sheet) : periodOf(s, d)
    periods.push({ p, sheet })
    d = addDays(periodEnd(p), 1)
  }

  const events: Event[] = periods.map(({ p, sheet }) => {
    const noun = periodNoun(p.days)
    const url = sheet?.status === "SENT" ? `${base}/timesheets/${sheet.id}` : `${base}/week?w=${p.start}`
    if (sheet?.status === "SENT") {
      return {
        uid: `due-${p.start}-${user.id}@clockd`,
        start: dueAt(p, s),
        minutes: 15,
        summary: `Timesheet sent ✓ (${hoursLabel(paidMin(sheet))})`,
        description: `${noun} of ${periodRange(p)}. Sent to payroll.`,
        url,
        alarmMin: null,
      }
    }
    const back = sheet?.status === "SENT_BACK"
    return {
      uid: `due-${p.start}-${user.id}@clockd`,
      start: dueAt(p, s),
      minutes: 15,
      summary: back ? "Timesheet sent back: needs a fix" : "Timesheet due",
      description: `${noun} of ${periodRange(p)}.${back && sheet?.sendBackNote ? ` What needs fixing: ${sheet.sendBackNote}` : ""} Fill it in and press Send Timesheet: ${url}`,
      url,
      alarmMin: s.remindMin,
    }
  })

  // their state's public holidays, as all-day events
  if (s.holidaysOn) {
    const holidays = await personHolidays(await stateOf(user.id, s), s, from, addDays(day, 366))
    for (const [date, h] of holidays) {
      events.push({ uid: `holiday-${date}-${user.id}@clockd`, start: new Date(0), minutes: 0, summary: `Public holiday: ${h.name}`, description: h.fullDay ? "Public holiday." : "Public holiday (part of the day).", url: `${base}/week?w=${date}`, alarmMin: null, allDay: date })
    }
  }

  if (user.seesAll) events.push(...(await adminEvents(s, from, to, base)))

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Clockd//Timesheets//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${text(`Clock'd timesheets${user.seesAll ? " (admin)" : ""}`)}`,
    `X-WR-CALDESC:${text(`When ${user.name}'s timesheets are due`)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...events.flatMap((e) => vevent(e, now)),
    "END:VCALENDAR",
  ]
  return lines.map(fold).join("\r\n") + "\r\n"
}

/**
 * One event per period (by the settings) saying how many are in, and who hasn't sent. Someone is in when their sent
 * timesheets cover the whole period (two sent weeks make a fortnight; one doesn't). People count from the day they joined.
 */
async function adminEvents(s: SettingsRow, from: string, to: string, base: string): Promise<Event[]> {
  const people = await db.user.findMany({ where: { active: true }, select: { id: true, name: true, createdAt: true }, orderBy: { name: "asc" } })
  const sheets = await db.timesheet.findMany({
    where: { status: "SENT", periodStart: { gte: toDb(addDays(from, -13)), lte: toDb(to) } },
    select: { userId: true, periodStart: true, periodDays: true },
  })
  const out: Event[] = []
  for (let d = from; d <= to; ) {
    const p = periodOf(s, d)
    const days = Array.from({ length: p.days }, (_, i) => addDays(p.start, i))
    const covered = (userId: string) => {
      const mine = sheets.filter((t) => t.userId === userId).map(periodOfSheet)
      return days.every((x) => mine.some((m) => m.start <= x && x <= periodEnd(m)))
    }
    // people who had joined by the end of the period
    const due = people.filter((u) => today(u.createdAt) <= periodEnd(p))
    const missing = due.filter((u) => !covered(u.id))
    d = addDays(periodEnd(p), 1)
    if (!due.length) continue
    out.push({
      uid: `admin-${p.start}@clockd`,
      start: dueAt(p, s),
      minutes: 15,
      summary: `Timesheets: ${due.length - missing.length} of ${due.length} in`,
      description: missing.length ? `Not sent yet for ${periodRange(p)}: ${missing.map((u) => u.name).join(", ")}.` : `Everyone has sent for ${periodRange(p)}.`,
      url: `${base}/admin?w=${p.start}`,
      alarmMin: null,
    })
  }
  return out
}

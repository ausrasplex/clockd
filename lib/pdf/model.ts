import "server-only"
import { addDays, dateShort, dayShort, fromDb, periodDates, periodRange, periodWord, showHours, showTime, weekday, type WeekResult } from "@/lib/hours"
import { HOLIDAY_WORKED, addonLabel, endOf, periodOfSheet, type Sheet } from "@/lib/timesheets"
import { when } from "@/lib/email-html"
import type { SettingsRow } from "@/lib/settings"

// Everything a layout can show, worked out once from a timesheet: days, jobs, totals and the {placeholders}.

/** spanMin: the job's own time; netMin: after the day's break (taken off the first job). */
/** holiday / leave: the day's public holiday or leave, as a row of its own after the jobs (paid normal hours, not worked). */
export type EntryVM = { job: string; start: number | null; finish: number | null; spanMin: number; netMin: number; normalMin: number | null; otMin: number | null; ot2Min: number | null; holiday?: true; leave?: true; unpaid?: { name: string; min: number } }
/** unpaid: unpaid leave. Its row says how many hours, but its own hours are 0 so every column still adds up. */
/** A row that's not worked (a public holiday or leave, usually paid): no times, and not a job. */
export const notWorked = (e: EntryVM) => !!(e.holiday || e.leave)
export type DayVM = {
  date: string
  entries: EntryVM[]
  breakMin: number
  workedMin: number
  holidayMin: number // public holiday hours (in normalMin, not in workedMin)
  leaveMin: number // paid leave hours (in normalMin, not in workedMin)
  normalMin: number
  otMin: number
  ot15Min: number
  ot2Min: number
  addons: string[]
  notes: string
}
export type JobVM = { label: string; code: string; name: string; totalMin: number; byDay: Record<string, number> }

export type Model = {
  mode: "HOURS" | "TOTALS"
  breaks: boolean
  split: boolean
  showNotes: boolean
  signatures: boolean
  periodDays: number
  dates: string[]
  days: DayVM[] // every date in the period, empty or not
  weeks: { n: number; label: string; dates: string[]; totalMin: number }[]
  jobs: JobVM[]
  t: WeekResult // the hours to be paid: worked, public holidays and paid leave
  workedMin: number // worked hours only
  values: Record<string, string> // the {placeholders}
  company: string
  brand: string
  logo: { data: Buffer; format: "png" | "jpg" } | null
  leaveTypes: { name: string; min: number }[] // each kind of paid leave taken this period, most first
  dayMin: number // a full day's hours, for counting leave and holidays in days
}

export type Rundown = {
  workedNormal: number
  ot: number
  ot15: number
  ot2: number
  workedDays: number
  otDays: number
  leave: { name: string; min: number; days: number }[]
  holidays: { name: string; min: number; days: number }[]
  unpaid: { name: string; min: number; days: number }[] // unpaid leave: not in any of the other numbers
  total: number
  normal: number
  paidDays: number
}

/** The Totals block's numbers for some days (a whole period, or one week of a fortnight). Days are in day-lengths. */
export function rundownFor(days: DayVM[], dayMin: number): Rundown {
  const frac = (min: number) => Math.round((min / (dayMin || 456)) * 2) / 2
  const leave = new Map<string, { name: string; min: number; days: number }>()
  const holidays = new Map<string, { name: string; min: number; days: number }>()
  const unpaid = new Map<string, { name: string; min: number; days: number }>()
  for (const d of days) {
    for (const e of d.entries) {
      if (e.unpaid) {
        const x = unpaid.get(e.unpaid.name) ?? { name: e.unpaid.name, min: 0, days: 0 }
        x.min += e.unpaid.min
        x.days += frac(e.unpaid.min)
        unpaid.set(e.unpaid.name, x)
      }
      if (e.leave && e.spanMin) {
        const x = leave.get(e.job) ?? { name: e.job, min: 0, days: 0 }
        x.min += e.spanMin
        x.days += frac(e.spanMin)
        leave.set(e.job, x)
      }
      if (e.holiday && e.spanMin) {
        const name = e.job.replace(/^Public Holiday · /, "")
        const x = holidays.get(name) ?? { name, min: 0, days: 0 }
        x.min += e.spanMin
        x.days += frac(e.spanMin)
        holidays.set(name, x)
      }
    }
  }
  const sum = (f: (d: DayVM) => number) => days.reduce((t, d) => t + f(d), 0)
  const ot = sum((d) => d.otMin)
  const normal = sum((d) => d.normalMin)
  const leaveMin = sum((d) => d.leaveMin)
  const holidayMin = sum((d) => d.holidayMin)
  return {
    workedNormal: normal - leaveMin - holidayMin,
    ot,
    ot15: sum((d) => d.ot15Min),
    ot2: sum((d) => d.ot2Min),
    workedDays: days.filter((d) => d.workedMin > 0).length,
    otDays: days.filter((d) => d.otMin > 0).length,
    leave: [...leave.values()].sort((a, b) => b.min - a.min),
    holidays: [...holidays.values()],
    unpaid: [...unpaid.values()],
    total: normal + ot,
    normal,
    paidDays: days.filter((d) => d.workedMin + d.leaveMin + d.holidayMin > 0).length,
  }
}

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
export const weekdayName = (d: string) => DAY_NAMES[weekday(d)]

export function buildModel(sheet: Sheet, t: WeekResult, s: SettingsRow): Model {
  const p = periodOfSheet(sheet)
  const dates = periodDates(p)
  const hoursMode = sheet.mode === "HOURS"
  const byDate = new Map(sheet.days.map((d) => [fromDb(d.date), d]))
  const totals = new Map(t.days.map((d) => [d.date, d]))

  const days: DayVM[] = dates.map((date) => {
    const d = byDate.get(date)
    const r = totals.get(date)
    const entries: EntryVM[] = (d?.entries ?? []).map((e) => ({
      job: e.jobLabel || "No job",
      start: e.startMin,
      finish: e.finishMin,
      spanMin: hoursMode
        ? e.startMin != null && e.finishMin != null
          ? e.finishMin >= e.startMin
            ? e.finishMin - e.startMin
            : e.finishMin + 1440 - e.startMin
          : 0
        : (e.normalMin ?? 0) + (e.otMin ?? 0) + (e.ot2Min ?? 0),
      netMin: 0,
      normalMin: e.normalMin,
      otMin: e.otMin,
      ot2Min: e.ot2Min,
    }))
    const worked = entries.length
    if (d?.holidayName) {
      entries.push({ job: `Public Holiday · ${d.holidayName}`, start: null, finish: null, spanMin: d.holidayMin, netMin: d.holidayMin, normalMin: d.holidayMin, otMin: null, ot2Min: null, holiday: true })
    }
    // leave (Annual, RDO, Sick…) is a line of its own too, paid at normal time
    const leaveMin = d?.leaveUnpaid ? 0 : (d?.leaveMin ?? 0)
    if (d?.leaveUnpaid && d.leaveMin > 0) {
      const name = d.leaveType?.name ?? "Unpaid Leave"
      const job = `${name} (${/unpaid/i.test(name) ? "" : "unpaid, "}${showHours(d.leaveMin)}h)`
      entries.push({ job, start: null, finish: null, spanMin: 0, netMin: 0, normalMin: 0, otMin: null, ot2Min: null, leave: true, unpaid: { name, min: d.leaveMin } })
    } else if (leaveMin > 0) {
      entries.push({ job: d?.leaveType?.name ?? "Leave", start: null, finish: null, spanMin: leaveMin, netMin: leaveMin, normalMin: leaveMin, otMin: null, ot2Min: null, leave: true })
    }
    return {
      date,
      entries,
      breakMin: hoursMode && sheet.breaks && worked ? (d?.breakMin ?? 0) : 0, // no break on a day of only leave or a holiday
      workedMin: r?.workedMin ?? 0,
      holidayMin: d?.holidayMin ?? 0,
      leaveMin,
      normalMin: (r?.normalMin ?? 0) + leaveMin,
      otMin: r?.otMin ?? 0,
      ot15Min: r?.ot15Min ?? 0,
      ot2Min: r?.ot2Min ?? 0,
      addons: [
        ...(d?.addons ?? []).map(addonLabel),
        ...(d?.holidayName && worked ? [HOLIDAY_WORKED] : []),
      ],
      notes: d?.notes ?? "",
    }
  })

  // hours per job: a day's break comes off its first job (and the next, if it's longer)
  const jobMap = new Map<string, JobVM>()
  for (const d of days) {
    let breakLeft = d.breakMin
    for (const e of d.entries) {
      if (notWorked(e)) continue
      const take = Math.min(breakLeft, e.spanMin)
      breakLeft -= take
      e.netMin = e.spanMin - take
      const [code, ...rest] = e.job.split(" · ")
      const j = jobMap.get(e.job) ?? { label: e.job, code, name: rest.join(" · "), totalMin: 0, byDay: {} }
      j.totalMin += e.spanMin - take
      j.byDay[d.date] = (j.byDay[d.date] ?? 0) + e.spanMin - take
      jobMap.set(e.job, j)
    }
  }
  const jobs = [...jobMap.values()].sort((a, b) => b.totalMin - a.totalMin)

  const weeks = Array.from({ length: Math.max(1, Math.round(p.days / 7)) }, (_, i) => {
    const wd = dates.slice(i * 7, i * 7 + 7)
    return { n: i + 1, label: `Week ${i + 1} · ${periodRange({ start: wd[0], days: 7 })}`, dates: wd, totalMin: days.filter((d) => wd.includes(d.date)).reduce((x, d) => x + d.workedMin + d.holidayMin + d.leaveMin, 0) }
  })

  // totals are the hours to be paid, so paid leave is in them (as normal hours)
  const leaveTotal = days.reduce((a, d) => a + d.leaveMin, 0)
  const paid: WeekResult = { ...t, totalMin: t.totalMin + leaveTotal, normalMin: t.normalMin + leaveTotal }
  const workedMin = days.reduce((a, d) => a + d.workedMin, 0)

  const word = periodWord(p.days)
  const end = endOf(sheet)
  const split = s.otSplit
  const h = (m: number) => `${showHours(m)}h`
  const company = s.companyName.trim() || "Your Company"
  const values: Record<string, string> = {
    name: sheet.user.name,
    firstName: sheet.user.name.trim().split(/\s+/)[0] ?? "",
    email: sheet.user.email,
    company,
    period: word,
    Period: word[0].toUpperCase() + word.slice(1),
    PERIOD: word.toUpperCase(),
    periodly: p.days === 14 ? "FORTNIGHTLY" : "WEEKLY",
    range: periodRange(p),
    periodStart: dateShort(p.start, true),
    periodEnd: dateShort(end, true),
    periodEndDay: dayShort(end).split(" ")[0],
    ending: `${p.days === 14 ? "fortnight ending" : "w/e"} ${dateShort(end, true)}`,
    leave: showHours(leaveTotal),
    holidays: showHours(sheet.days.reduce((a, d) => a + d.holidayMin, 0)),
    sent: sheet.sentAt ? when(sheet.sentAt) : "not sent yet",
    amended: sheet.amendedAt ? when(sheet.amendedAt) : "",
    total: h(paid.totalMin),
    worked: h(workedMin),
    normal: h(paid.normalMin),
    overtime: h(t.otMin),
    ot15: h(t.ot15Min),
    ot2: h(t.ot2Min),
    overtimeDetail: split
      ? `1.5× ${showHours(t.ot15Min)} · 2× ${showHours(t.ot2Min)}`
      : sheet.mode === "TOTALS"
        ? "As entered"
        : t.days
            .filter((d) => d.otMin)
            .map((d) => `${dayShort(d.date).split(" ")[0]} ${showHours(d.otMin)}`)
            .join(" · ") || `None this ${word}`,
    days: String(days.filter((d) => d.entries.some((e) => !notWorked(e))).length),
    jobs: String(jobs.length),
    ref: `CK-${sheet.id.slice(-6).toUpperCase()}`,
  }

  return {
    mode: sheet.mode,
    breaks: sheet.breaks,
    split,
    showNotes: s.pdfNotes,
    signatures: s.pdfSignatures,
    periodDays: p.days,
    dates,
    days,
    weeks,
    jobs,
    t: paid,
    workedMin,
    values,
    company,
    brand: s.brandColor || "#2f86e6",
    logo: s.companyLogo && s.logoType ? { data: Buffer.from(s.companyLogo), format: s.logoType === "image/png" ? "png" : "jpg" } : null,
    leaveTypes: rundownFor(days, s.leaveDayMin).leave.map(({ name, min }) => ({ name, min })),
    dayMin: s.leaveDayMin,
  }
}

/** Fills {placeholders}; unknown ones are left as they are, so a typo shows on the page. */
export function fill(text: string, values: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? values[k] : m))
}

export const fmtTime = (m: number | null) => (m == null ? "" : showTime(m))
export const fmtHours = (m: number, blankZero = false) => (blankZero && !m ? "" : showHours(m))
export const nextDay = (d: string) => addDays(d, 1)

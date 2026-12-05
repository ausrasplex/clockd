// The days a leave request covers. Pure, so it's tested.
import { addDays, isWeekend } from "./hours.ts"

export type LeaveDay = { date: string; min: number }

/** Every weekday from `from` to `to` (inclusive) at `min` each; weekends only when asked. At most 366 days. */
export function leaveDays(from: string, to: string, min: number, weekends = false): LeaveDay[] {
  const out: LeaveDay[] = []
  for (let d = from; d <= to && out.length < 366; d = addDays(d, 1)) {
    if (weekends || !isWeekend(d)) out.push({ date: d, min })
  }
  return out
}

/** Checks days sent from the form: real dates inside the range, 15-minute steps up to 24h, no repeats, at least one. */
export function cleanLeaveDays(raw: unknown, from: string, to: string): LeaveDay[] | string {
  if (!Array.isArray(raw)) return "Add at least one day."
  const seen = new Set<string>()
  const out: LeaveDay[] = []
  for (const r of raw) {
    const date = String((r as LeaveDay)?.date ?? "")
    const min = Math.round(Number((r as LeaveDay)?.min))
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < from || date > to || seen.has(date)) continue
    if (!Number.isFinite(min) || min <= 0) continue
    if (min > 24 * 60) return "A leave day can't be more than 24 hours."
    seen.add(date)
    out.push({ date, min })
  }
  if (!out.length) return "Add at least one day with hours."
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

export const leaveTotal = (days: LeaveDay[]) => days.reduce((t, d) => t + d.min, 0)

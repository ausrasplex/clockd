import "server-only"
import { cache } from "react"
import { db } from "@/lib/db"
import { fromDb, periodFor, type Period, type Rules } from "@/lib/hours"

/** The one settings row, made with the defaults the first time it's read. */
export const getSettings = cache(async () => db.settings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} }))

export type SettingsRow = Awaited<ReturnType<typeof getSettings>>

/** The overtime rules for a timesheet of this length (the fortnightly limit only counts on fortnights). */
export function rulesOf(s: SettingsRow, periodDays = 7): Rules {
  return {
    dailyMin: s.otDailyMin,
    weeklyMin: s.otWeeklyMin,
    fortnightMin: periodDays === 14 ? s.otFortnightMin : null,
    weekendAllOt: s.weekendAllOt,
    split: s.otSplit ? { tier1Min: s.otTier1Min, sundayDouble: s.sundayDouble } : null,
  }
}

/** The period a date falls in, by the current settings (a new timesheet starts on this). */
export function periodOf(s: SettingsRow, date: string): Period {
  return periodFor(date, s.periodDays, s.periodAnchor ? fromDb(s.periodAnchor) : null)
}

export function mailReady(s: SettingsRow) {
  return Boolean(s.smtpHost && s.mailFrom)
}

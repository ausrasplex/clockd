import "server-only"
import { cache } from "react"
import { db } from "@/lib/db"
import type { Rules } from "@/lib/hours"

/** The one settings row, made with the defaults the first time it's read. */
export const getSettings = cache(async () => db.settings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} }))

export type SettingsRow = Awaited<ReturnType<typeof getSettings>>

export function rulesOf(s: SettingsRow): Rules {
  return { dailyMin: s.otDailyMin, weeklyMin: s.otWeeklyMin, weekendAllOt: s.weekendAllOt }
}

export function mailReady(s: SettingsRow) {
  return Boolean(s.smtpHost && s.mailFrom)
}

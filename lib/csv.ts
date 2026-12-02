import "server-only"
import { fromDb, showHours, showTime, weekEnding } from "@/lib/hours"
import { addonsOf, rowsOf, type Sheet } from "@/lib/timesheets"
import type { WeekResult } from "@/lib/hours"

// The CSV attached to each email, for payroll to import: one line per job per day, hours as decimals.

const cell = (v: string | number) => {
  const s = String(v)
  // quote anything with a comma, quote or line break; a leading = + - @ is prefixed so spreadsheets don't run it
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function csvOf(sheet: Sheet, t: WeekResult) {
  const otByDay = new Map(t.days.map((d) => [d.date, d.otMin]))
  const addons = addonsOf(sheet)
  const head = ["Person", "Email", "Week ending", "Date", "Job", "Start", "Finish", "Break (min)", "Job hours", "Normal hours", "Overtime hours", "Day total", "Day overtime", "Add-ons", "Notes"]
  const lines = [head]
  for (const r of rowsOf(sheet)) {
    lines.push([
      sheet.user.name,
      sheet.user.email,
      weekEnding(fromDb(sheet.weekStart)),
      r.date,
      r.job,
      showTime(r.start),
      showTime(r.finish),
      r.breakMin != null ? String(r.breakMin) : "",
      showHours(r.hoursMin),
      r.normalMin != null ? showHours(r.normalMin) : "",
      r.otMin != null ? showHours(r.otMin) : "",
      r.first ? showHours(r.dayMin) : "",
      r.first ? showHours(otByDay.get(r.date) ?? 0) : "",
      r.first ? addons.filter((a) => a.date === r.date).map((a) => a.addon).join(" ") : "",
      r.note,
    ])
  }
  lines.push(["Total", "", "", "", "", "", "", "", "", showHours(t.normalMin), showHours(t.otMin), showHours(t.totalMin), showHours(t.otMin), "", ""])
  return lines.map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n"
}

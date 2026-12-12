import "server-only"
import { showHours, showTime } from "@/lib/hours"
import { addonsOf, endOf, rowsOf, type Sheet } from "@/lib/timesheets"
import type { WeekResult } from "@/lib/hours"

// The CSV attached to each email, for payroll to import: one line per job per day, hours as decimals.

const cell = (v: string | number) => {
  const s = String(v)
  // quote anything with a comma, quote or line break; a leading = + - @ is prefixed so spreadsheets don't run it
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function csvOf(sheet: Sheet, t: WeekResult, split = false) {
  const otByDay = new Map(t.days.map((d) => [d.date, d]))
  const addons = addonsOf(sheet)
  const head = ["Person", "Email", "Period ending", "Date", "Job", "Start", "Finish", "Break (min)", "Job hours", "Normal hours", "Overtime hours", "Day total", "Day overtime", ...(split ? ["Day overtime 1.5×", "Day overtime 2×"] : []), "Add-ons", "Notes", "Leave hours", "Public holiday hours", "Worked on public holiday"]
  const lines = [head]
  for (const r of rowsOf(sheet)) {
    lines.push([
      sheet.user.name,
      sheet.user.email,
      endOf(sheet),
      r.date,
      r.job,
      showTime(r.start),
      showTime(r.finish),
      r.breakMin != null ? String(r.breakMin) : "",
      r.leave ? "" : showHours(r.hoursMin),
      r.normalMin != null ? showHours(r.normalMin) : "",
      r.otMin != null ? showHours(r.otMin) : "",
      r.first && !r.leave ? showHours(r.dayMin) : "",
      r.first ? showHours(otByDay.get(r.date)?.otMin ?? 0) : "",
      ...(split ? [r.first ? showHours(otByDay.get(r.date)?.ot15Min ?? 0) : "", r.first ? showHours(otByDay.get(r.date)?.ot2Min ?? 0) : ""] : []),
      r.first ? addons.filter((a) => a.date === r.date).map((a) => a.addon).join(" ") : "",
      r.note,
      r.leave ? showHours(r.hoursMin) : "",
      r.holiday ? showHours(r.hoursMin) : "",
      r.holidayWorked ? "Yes" : "",
    ])
  }
  const leaveMin = rowsOf(sheet).filter((r) => r.leave).reduce((a, r) => a + r.hoursMin, 0)
  const holidayMin = rowsOf(sheet).filter((r) => r.holiday).reduce((a, r) => a + r.hoursMin, 0)
  lines.push(["Total", "", "", "", "", "", "", "", "", showHours(t.normalMin), showHours(t.otMin), showHours(t.totalMin), showHours(t.otMin), ...(split ? [showHours(t.ot15Min), showHours(t.ot2Min)] : []), "", "", leaveMin ? showHours(leaveMin) : "", holidayMin ? showHours(holidayMin) : "", ""])
  return lines.map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n"
}

import "server-only"
import { titleCase } from "@/lib/names"
import { db } from "@/lib/db"
import { fromDb, parseHours, parseTime, showHours, showTime } from "@/lib/hours"
import { getSettings, rulesOf } from "@/lib/settings"
import type { DayInput, Sheet } from "@/lib/timesheets"
import type { DayState, EditorSetup } from "@/components/week/types"

// Turns a timesheet into the week editor's state, and the editor's days back into checked input for saving.

export async function jobOptions() {
  const jobs = await db.job.findMany({ where: { archivedAt: null }, orderBy: [{ code: "asc" }, { name: "asc" }] })
  return jobs.map((j) => ({ id: j.id, label: [j.code, j.name].filter(Boolean).join(" · ") }))
}

/** A timesheet's days in the editor's shape. */
export const daysOf = (sheet: Sheet): EditorSetup["days"] =>
  sheet.days.map((d) => ({
    date: fromDb(d.date),
    breakMin: d.breakMin,
    notes: d.notes,
    addons: d.addons,
    leave: d.leaveMin ? { type: d.leaveType?.name ?? "Leave", min: d.leaveMin, confirmed: d.leaveConfirmed, unpaid: d.leaveUnpaid || undefined } : undefined,
    holiday: d.holidayName ? { name: d.holidayName, min: d.holidayMin } : undefined,
    entries: d.entries.map((e) => ({
      key: e.id,
      jobId: e.jobId,
      jobLabel: e.jobLabel,
      start: e.startMin != null ? pad(showTime(e.startMin)) : "",
      finish: e.finishMin != null ? pad(showTime(e.finishMin)) : "",
      normal: e.normalMin != null ? showHours(e.normalMin) : "",
      ot: e.otMin != null && e.otMin > 0 ? showHours(e.otMin) : "",
      ot2: e.ot2Min != null && e.ot2Min > 0 ? showHours(e.ot2Min) : "",
    })),
  }))

export async function editorSetup(sheet: Sheet): Promise<EditorSetup> {
  const s = await getSettings()
  return {
    sheetId: sheet.id,
    periodStart: fromDb(sheet.periodStart),
    periodDays: sheet.periodDays,
    mode: sheet.mode,
    breaks: sheet.breaks,
    defaultBreakMin: s.defaultBreakMin,
    rules: rulesOf(s, sheet.periodDays),
    dayNoticeMin: s.dayNoticeMin,
    jobs: await jobOptions(),
    days: daysOf(sheet),
  }
}

/** "7:00" → "07:00" for <input type="time"> */
const pad = (t: string) => (t.length === 4 ? `0${t}` : t)

const ADDON_IDS = new Set(["travel", "meal", "leave"])

/** Checks a day from the editor. Returns the input to save, or an error to show. */
export function checkDay(d: DayState, mode: "HOURS" | "TOTALS", dates: string[], knownJobs: Map<string, string>): DayInput | { error: string } {
  if (!dates.includes(d.date)) return { error: "That day isn't in this timesheet." }
  const breakMin = Math.round(Number(d.breakMin) || 0)
  if (breakMin < 0 || breakMin > 600) return { error: "The break should be between 0 and 10 hours." }
  const entries: DayInput["entries"] = []
  for (const e of (d.entries ?? []).slice(0, 30)) {
    const jobId = e.jobId && knownJobs.has(e.jobId) ? e.jobId : null
    const jobLabel = (jobId ? knownJobs.get(jobId)! : titleCase(String(e.jobLabel ?? ""))).slice(0, 200)
    if (mode === "HOURS") {
      const s = e.start ? parseTime(e.start) : null
      const f = e.finish ? parseTime(e.finish) : null
      if ((e.start && s == null) || (e.finish && f == null)) return { error: "Use times like 7:00 or 15:30." }
      if (s == null && f == null && !jobLabel) continue // an empty block
      entries.push({ jobId, jobLabel, startMin: s, finishMin: f, normalMin: null, otMin: null, ot2Min: null })
    } else {
      const n = parseHours(e.normal ?? "")
      const o = parseHours(e.ot ?? "")
      const o2 = parseHours(e.ot2 ?? "")
      if (n == null || o == null || o2 == null) return { error: "Use hours like 7.5 or 7:30." }
      if (n + o + o2 > 24 * 60) return { error: "That's more than 24 hours on one job." }
      if (!n && !o && !o2 && !jobLabel) continue
      entries.push({ jobId, jobLabel, startMin: null, finishMin: null, normalMin: n, otMin: o, ot2Min: o2 || null })
    }
  }
  return {
    date: d.date,
    breakMin,
    notes: String(d.notes ?? "").slice(0, 1000),
    addons: (d.addons ?? []).filter((a) => ADDON_IDS.has(a)),
    entries,
  }
}

/** Plain-words differences between two versions of a day, for an amended timesheet. */
export function describeChanges(before: DayInput | undefined, after: DayInput | undefined, mode: "HOURS" | "TOTALS", label: string): string[] {
  const show = (d: DayInput | undefined) =>
    !d || !d.entries.length
      ? "nothing"
      : d.entries
          .map((e) =>
            mode === "HOURS"
              ? `${e.jobLabel || "no job"} ${showTime(e.startMin)}–${showTime(e.finishMin)}`
              : `${e.jobLabel || "no job"} ${showHours(e.normalMin ?? 0)}+${showHours(e.otMin ?? 0)}OT${e.ot2Min ? `+${showHours(e.ot2Min)}×2` : ""}`
          )
          .join(", ")
  const out: string[] = []
  const a = show(before)
  const b = show(after)
  if (a !== b) out.push(`${label}: ${a} → ${b}`)
  if ((before?.breakMin ?? 0) !== (after?.breakMin ?? 0) && mode === "HOURS") out.push(`${label} break ${before?.breakMin ?? 0} → ${after?.breakMin ?? 0} min`)
  if ((before?.addons ?? []).join() !== (after?.addons ?? []).join()) out.push(`${label} add-ons changed`)
  if ((before?.notes ?? "") !== (after?.notes ?? "")) out.push(`${label} notes changed`)
  return out
}

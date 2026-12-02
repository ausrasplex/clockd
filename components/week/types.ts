// Shapes passed from the server pages to the week editor (plain data, so they cross into the client).

export type JobOption = { id: string; label: string }

export type EntryState = {
  key: string
  jobId: string | null // null: typed in (not on the job list)
  jobLabel: string
  start: string // "07:00" (HOURS)
  finish: string
  normal: string // "7.5" (TOTALS)
  ot: string
}

export type DayState = { date: string; breakMin: number; notes: string; addons: string[]; entries: EntryState[] }

export type EditorSetup = {
  sheetId: string
  periodStart: string // a Monday
  periodDays: number // 7 or 14
  mode: "HOURS" | "TOTALS"
  breaks: boolean
  defaultBreakMin: number
  rules: { dailyMin: number | null; weeklyMin: number | null; fortnightMin?: number | null; weekendAllOt: boolean }
  jobs: JobOption[]
  days: DayState[] // only days with something in them
}

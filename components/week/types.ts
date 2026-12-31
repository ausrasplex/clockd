import type { Rules } from "@/lib/hours"

// Shapes passed from the server pages to the week editor (plain data, so they cross into the client).

export type JobOption = { id: string; label: string }

export type EntryState = {
  key: string
  jobId: string | null // null: typed in (not on the job list)
  jobLabel: string
  start: string // "07:00" (HOURS)
  finish: string
  normal: string // "7.5" (TOTALS)
  ot: string // overtime, or time and a half with split overtime
  ot2: string // double time (split overtime)
}

/** Leave on a day, from an approved request. Read-only in the editor: changed with Confirm or Not Taking It. */
export type DayLeave = { type: string; min: number; confirmed: boolean; unpaid?: boolean }
/** A public holiday on a day (for the person's state). Read-only: it comes from Settings › Public Holidays. */
export type DayHoliday = { name: string; min: number }
export type DayState = { date: string; breakMin: number; notes: string; addons: string[]; entries: EntryState[]; leave?: DayLeave; holiday?: DayHoliday }

export type EditorSetup = {
  sheetId: string
  periodStart: string // a Monday
  periodDays: number // 7 or 14
  mode: "HOURS" | "TOTALS"
  breaks: boolean
  defaultBreakMin: number
  rules: Rules
  dayNoticeMin: number | null // days longer than this get a notice (just so people notice; not a limit)
  jobs: JobOption[]
  days: DayState[] // only days with something in them
  planned?: { startsOn: string } // a period that hasn't started: it can be filled in, not sent until it starts
  previous?: { periodStart: string; periodDays: number; days: DayState[] } // the period before, for Copy Last Week
}

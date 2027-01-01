import "server-only"
import { addDays, mondayOf, toDb, today } from "@/lib/hours"
import type { Sheet } from "@/lib/timesheets"
import type { SettingsRow } from "@/lib/settings"
import { periodOf } from "@/lib/settings"

// A made-up timesheet for previewing layouts before anyone has sent one: Sam's week from the mockups
// (a fortnight when the period is fortnightly), in the entry mode Settings has now.

type E = { job: string; s: number; f: number }
const J1 = "J-2214 · 18 Collins St fit-out"
const J2 = "J-2231 · Docklands switchroom"
const J3 = "J-2208 · Southbank service call"
const WEEK: (E[] | null)[] = [
  [{ job: J1, s: 420, f: 930 }],
  [{ job: J1, s: 420, f: 960 }],
  [{ job: J2, s: 390, f: 900 }],
  [
    { job: J1, s: 420, f: 600 },
    { job: J3, s: 600, f: 690 },
  ],
  [], // annual leave (LEAVE below)
  null,
  null,
]
/** Leave in the sample, as in the mockups: half a sick day Thursday, annual leave Friday (fractions of a leave day). */
const LEAVE: Record<number, { name: string; part: number }> = { 3: { name: "Sick Leave", part: 0.5 }, 4: { name: "Annual Leave", part: 1 } }
const WEEK2: (E[] | null)[] = [[{ job: J2, s: 390, f: 1050 }], [{ job: J2, s: 390, f: 900 }], [{ job: J1, s: 420, f: 930 }], [{ job: J1, s: 420, f: 930 }], [{ job: J3, s: 420, f: 870 }], [{ job: J3, s: 420, f: 660 }], null]

export function sampleSheet(s: SettingsRow): Sheet {
  const p = periodOf(s, mondayOf(today()))
  const plan = p.days === 14 ? [...WEEK, ...WEEK2] : WEEK
  const totals = s.entryMode === "TOTALS"
  const days = plan.flatMap((entries, i) => {
    if (!entries) return []
    const date = addDays(p.start, i)
    const breakMin = !totals && s.breaksEnabled && entries.length ? 30 : 0
    const leave = i < 7 ? LEAVE[i] : undefined
    return [
      {
        id: `sample-day-${i}`,
        timesheetId: "sample",
        date: toDb(date),
        breakMin,
        notes: i === 3 ? "Level 3 cable tray, pulled sub-mains" : "",
        addons: i === 2 ? ["travel"] : [],
        leaveMin: leave ? Math.round(s.leaveDayMin * leave.part) : 0,
        leaveTypeId: leave ? `sample-${leave.name}` : null,
        leaveType: leave ? { name: leave.name } : null,
        leaveUnpaid: false,
        leaveRequestId: null,
        holidayName: "",
        holidayMin: 0,
        entries: entries.map((e, k) => {
          const span = e.f - e.s - (k === 0 ? breakMin : 0)
          return {
            id: `sample-${i}-${k}`,
            dayId: `sample-day-${i}`,
            position: k,
            jobId: null,
            jobLabel: e.job,
            startMin: totals ? null : e.s,
            finishMin: totals ? null : e.f,
            normalMin: totals ? Math.min(span, 480) : null,
            otMin: totals ? Math.min(Math.max(0, span - 480), s.otSplit ? s.otTier1Min : 1440) : null,
            ot2Min: totals && s.otSplit ? Math.max(0, span - 480 - s.otTier1Min) : null,
          }
        }),
      },
    ]
  })
  const now = new Date()
  return {
    id: "ck-sample", // its reference reads CK-SAMPLE
    userId: "sample",
    user: { id: "sample", name: "Sam Taylor", email: "sam@example.com" },
    periodStart: toDb(p.start),
    periodDays: p.days,
    status: "SENT",
    mode: s.entryMode,
    breaks: s.breaksEnabled,
    totalMin: 0,
    normalMin: 0,
    otMin: 0,
    ot15Min: 0,
    ot2Min: 0,
    sentAt: now,
    amendedAt: null,
    sentBackAt: null,
    sendBackNote: null,
    emailStatus: "DELIVERED",
    emailError: null,
    createdAt: now,
    updatedAt: now,
    days,
  } as unknown as Sheet
}

"use client"

import { useState } from "react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"
import { DatePicker } from "@/components/ui/date-picker"

/**
 * The timesheet period (weekly or fortnightly) and how hours are entered (Hours or Totals), with the parts that only
 * apply to one choice shown when it's picked.
 */
export function FieldsForm({
  period: initialPeriod,
  anchor,
  mode: initialMode,
  breaks: initialBreaks,
  defaultBreakMin,
  otDaily,
  dayNotice,
  otWeekly,
  otFortnight,
  weekendAllOt,
  otSplit: initialSplit,
  otTier1: otTier1,
  sundayDouble,
}: {
  otSplit: boolean
  otTier1: string
  sundayDouble: boolean
  period: number
  anchor: string // YYYY-MM-DD, a Monday
  otFortnight: string
  mode: "HOURS" | "TOTALS"
  breaks: boolean
  defaultBreakMin: number
  otDaily: string
  dayNotice: string
  otWeekly: string
  weekendAllOt: boolean
}) {
  const [period, setPeriod] = useState(initialPeriod)
  const [mode, setMode] = useState(initialMode)
  const [split, setSplit] = useState(initialSplit)
  const [breaks, setBreaks] = useState(initialBreaks)
  return (
    <>
      <input type="hidden" name="periodDays" value={period} />
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-2 text-sm font-bold">Timesheet period</legend>
        <div className="grid grid-cols-2 gap-1 rounded-full bg-bg p-1">
          {[7, 14].map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={cn("min-h-10 cursor-pointer rounded-full text-sm font-extrabold", period === p ? "bg-primary text-primary-foreground" : "text-ink")}
            >
              {p === 14 ? "Fortnightly" : "Weekly"}
            </button>
          ))}
        </div>
        {period === 14 ? (
          <label className="flex flex-col gap-1.5 text-xs font-bold">
            First fortnight starts
            <DatePicker name="periodAnchor" defaultValue={anchor} aria-label="First fortnight starts" required />
            <span className="font-medium text-muted-foreground">
              Pick a Monday that starts one of payroll&apos;s fortnights (another day moves to its Monday). Days before it stay weekly, and timesheets already started keep their
              period.
            </span>
          </label>
        ) : (
          <input type="hidden" name="periodAnchor" value={anchor} />
        )}
      </fieldset>

      <input type="hidden" name="entryMode" value={mode} />
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-2 text-sm font-bold">How hours are entered</legend>
        <div className="grid grid-cols-2 gap-1 rounded-full bg-bg p-1">
          {(["HOURS", "TOTALS"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={cn("min-h-10 cursor-pointer rounded-full text-sm font-extrabold", mode === m ? "bg-primary text-primary-foreground" : "text-ink")}
            >
              {m === "HOURS" ? "Hours" : "Totals"}
            </button>
          ))}
        </div>
        <p className="text-xs leading-normal text-muted-foreground">
          <b className="text-ink">Hours:</b> start and finish times; Clock&apos;d works out overtime from the limits below.
          <br />
          <b className="text-ink">Totals:</b> people type normal and overtime hours themselves; no times, breaks or limits.
          <br />
          Timesheets that already have hours in them keep the way they were started.
        </p>
      </fieldset>

      <div className="flex flex-col gap-2.5 rounded-xl bg-surface2 p-3.5">
        <label className="flex items-center gap-3">
          <span className="flex flex-1 flex-col">
            <span className="text-[13px] font-extrabold">Split overtime into 1.5× and 2×</span>
            <span className="text-xs text-muted-foreground">
              {mode === "HOURS" ? "Clock'd works out time and a half and double time." : "People type time and a half and double time separately."} The Classic form and Ledger layouts show
              them in their own columns.
            </span>
          </span>
          <input type="checkbox" name="otSplit" checked={split} onChange={(e) => setSplit(e.target.checked)} className="size-6 accent-primary" />
        </label>
        {split && mode === "HOURS" ? (
          <>
            <label className="flex flex-col gap-1.5 text-xs font-bold">
              Hours of each day&apos;s overtime at 1.5×, before 2×
              <Input name="otTier1" defaultValue={otTier1} inputMode="decimal" className="bg-surface" />
            </label>
            <label className="flex items-center gap-2.5 text-[13px] font-semibold">
              <input type="checkbox" name="sundayDouble" defaultChecked={sundayDouble} className="size-[18px] accent-primary" />
              Sunday: all hours double time
            </label>
            <span className="text-xs text-muted-foreground">Saturday follows the same rule as other days; tick &ldquo;Saturday and Sunday are all overtime&rdquo; below to make all of it overtime.</span>
          </>
        ) : (
          <>
            <input type="hidden" name="otTier1" value={otTier1} />
            {sundayDouble ? <input type="hidden" name="sundayDouble" value="on" /> : null}
          </>
        )}
      </div>

      {mode === "HOURS" ? (
        <>
          <div className="flex flex-col gap-2.5 rounded-xl bg-surface2 p-3.5">
            <span className="text-[13px] font-extrabold">Overtime starts after</span>
            <div className={cn("grid gap-2", period === 14 ? "grid-cols-3" : "grid-cols-2")}>
              <label className="flex flex-col gap-1.5 text-xs font-bold">
                Hours a day
                <Input name="otDaily" defaultValue={otDaily} inputMode="decimal" placeholder="None" className="bg-surface" />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold">
                Hours a week
                <Input name="otWeekly" defaultValue={otWeekly} inputMode="decimal" placeholder="None" className="bg-surface" />
              </label>
              {period === 14 ? (
                <label className="flex flex-col gap-1.5 text-xs font-bold">
                  Hours a fortnight
                  <Input name="otFortnight" defaultValue={otFortnight} inputMode="decimal" placeholder="None" className="bg-surface" />
                </label>
              ) : (
                <input type="hidden" name="otFortnight" value={otFortnight} />
              )}
            </div>
            <label className="flex items-center gap-2.5 text-[13px] font-semibold">
              <input type="checkbox" name="weekendAllOt" defaultChecked={weekendAllOt} className="size-[18px] accent-primary" />
              Saturday and Sunday are all overtime
            </label>
            <span className="text-xs text-muted-foreground">
              Leave any blank to not use it. With more than one, whichever gives the most overtime wins.{period === 14 ? " The weekly limit applies to each week of the fortnight on its own." : ""}
            </span>
          </div>
          <label className="flex items-center gap-3">
            <span className="flex flex-1 flex-col">
              <span className="text-sm font-bold">Breaks</span>
              <span className="text-xs text-muted-foreground">Ask for a break each day and take it off the hours. Off: hours are finish minus start.</span>
            </span>
            <input type="checkbox" name="breaksEnabled" checked={breaks} onChange={(e) => setBreaks(e.target.checked)} className="size-6 accent-primary" />
          </label>
          {breaks ? (
            <label className="flex flex-col gap-1.5 text-xs font-bold">
              Default break (minutes, unpaid)
              <Input name="defaultBreakMin" defaultValue={defaultBreakMin} inputMode="numeric" />
            </label>
          ) : (
            <input type="hidden" name="defaultBreakMin" value={defaultBreakMin} />
          )}
        </>
      ) : (
        <>
          <input type="hidden" name="otDaily" value={otDaily} />
          <input type="hidden" name="otWeekly" value={otWeekly} />
          <input type="hidden" name="otFortnight" value={otFortnight} />
          {weekendAllOt ? <input type="hidden" name="weekendAllOt" value="on" /> : null}
          {breaks ? <input type="hidden" name="breaksEnabled" value="on" /> : null}
          <input type="hidden" name="defaultBreakMin" value={defaultBreakMin} />
        </>
      )}
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        Let people know when a day goes over (hours)
        <Input name="dayNotice" defaultValue={dayNotice} inputMode="decimal" placeholder="Off" />
        <span className="font-medium text-muted-foreground">A small notice on that day, in case it&apos;s a mistake. It doesn&apos;t stop anyone: overtime is fine. Blank turns it off.</span>
      </label>
    </>
  )
}

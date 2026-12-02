"use client"

import { useState } from "react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"

/** How hours are entered (Hours or Totals), with the parts that only apply to Hours shown when it's picked. */
export function FieldsForm({ mode: initialMode, breaks: initialBreaks, defaultBreakMin, otDaily, otWeekly, weekendAllOt }: {
  mode: "HOURS" | "TOTALS"
  breaks: boolean
  defaultBreakMin: number
  otDaily: string
  otWeekly: string
  weekendAllOt: boolean
}) {
  const [mode, setMode] = useState(initialMode)
  const [breaks, setBreaks] = useState(initialBreaks)
  return (
    <>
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
          Weeks that already have hours in them keep the way they were started.
        </p>
      </fieldset>

      {mode === "HOURS" ? (
        <>
          <div className="flex flex-col gap-2.5 rounded-xl bg-surface2 p-3.5">
            <span className="text-[13px] font-extrabold">Overtime starts after</span>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1.5 text-xs font-bold">
                Hours a day
                <Input name="otDaily" defaultValue={otDaily} inputMode="decimal" placeholder="No daily limit" className="bg-surface" />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold">
                Hours a week
                <Input name="otWeekly" defaultValue={otWeekly} inputMode="decimal" placeholder="No weekly limit" className="bg-surface" />
              </label>
            </div>
            <label className="flex items-center gap-2.5 text-[13px] font-semibold">
              <input type="checkbox" name="weekendAllOt" defaultChecked={weekendAllOt} className="size-[18px] accent-primary" />
              Saturday and Sunday are all overtime
            </label>
            <span className="text-xs text-muted-foreground">Leave one blank to use only the other. With both, whichever gives more overtime wins.</span>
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
          {weekendAllOt ? <input type="hidden" name="weekendAllOt" value="on" /> : null}
          {breaks ? <input type="hidden" name="breaksEnabled" value="on" /> : null}
          <input type="hidden" name="defaultBreakMin" value={defaultBreakMin} />
        </>
      )}
    </>
  )
}

"use client"

import { useActionState, useMemo, useState } from "react"
import { X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Pick } from "@/components/ui/pick"
import { FormError } from "@/components/auth-card"
import { SubmitButton } from "@/components/submit-button"
import { addDays, dayLong, parseHours, showHours } from "@/lib/hours"
import { leaveDays } from "@/lib/leave-days"
import { applyForLeave } from "./actions"

type Type = { id: string; name: string; autoApprove: boolean }

/**
 * Apply for leave: a type, the first and last day, then every day in between with its hours (the default filled in,
 * changeable for half days, removable for days you're working). Weekends are left out unless asked for.
 */
export function ApplyForm({ types, dayMin, from: start, backToWeek }: { types: Type[]; dayMin: number; from: string; backToWeek?: boolean }) {
  const [state, run] = useActionState(applyForLeave, undefined)
  const [typeId, setTypeId] = useState(types[0]?.id ?? "")
  const [from, setFrom] = useState(start)
  const [to, setTo] = useState(start)
  const [weekends, setWeekends] = useState(false)
  // per-day changes on top of the default: hours typed, or removed
  const [hours, setHours] = useState<Record<string, string>>({})
  const [removed, setRemoved] = useState<Set<string>>(new Set())

  const end = to < from ? from : to
  const days = useMemo(
    () => (from && end && end <= addDays(from, 365) ? leaveDays(from, end, dayMin, weekends) : []).filter((d) => !removed.has(d.date)),
    [from, end, dayMin, weekends, removed]
  )
  const withHours = days.map((d) => ({ date: d.date, min: hours[d.date] !== undefined ? (parseHours(hours[d.date]) ?? 0) : d.min }))
  const total = withHours.reduce((t, d) => t + d.min, 0)
  const type = types.find((t) => t.id === typeId)
  const plain = showHours(dayMin).replace(/\.0$/, "")

  return (
    <form action={run} className="flex flex-col gap-4">
      <FormError message={state?.error} />
      <input type="hidden" name="typeId" value={typeId} />
      {backToWeek ? <input type="hidden" name="back" value="week" /> : null}
      <input type="hidden" name="days" value={JSON.stringify(withHours)} />

      <section className="flex flex-col gap-3.5 rounded-3xl bg-surface p-4">
        <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
          Kind of leave
          <Pick value={typeId} onValueChange={setTypeId} aria-label="Kind of leave" options={types.map((t) => ({ value: t.id, label: t.name, hint: t.autoApprove ? "Approved straight away" : "An admin approves it" }))} />
        </label>
        <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
            First day
            <Input
              type="date"
              name="from"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value)
                if (e.target.value > to) setTo(e.target.value)
              }}
              required
              className="appearance-none px-3"
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
            Last day
            <Input type="date" name="to" value={end} min={from} onChange={(e) => setTo(e.target.value)} required className="appearance-none px-3" />
          </label>
        </div>
        <label className="flex items-center gap-2.5 text-[13px] font-semibold">
          <input type="checkbox" checked={weekends} onChange={(e) => setWeekends(e.target.checked)} className="size-[18px] accent-primary" />
          Include weekends
        </label>
      </section>

      <section className="flex flex-col gap-1 rounded-3xl bg-surface p-4">
        <div className="flex items-baseline justify-between pb-1">
          <span className="text-[15px] font-extrabold">
            {days.length} day{days.length === 1 ? "" : "s"} · {showHours(total)}h
          </span>
          <span className="text-xs text-muted-foreground">{plain}h a day; change one for a half day</span>
        </div>
        {days.length ? (
          <ul className="flex flex-col">
            {days.map((d) => (
              <li key={d.date} className="flex items-center gap-2 border-t border-line py-2 first:border-t-0">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{dayLong(d.date)}</span>
                <Input
                  inputMode="decimal"
                  aria-label={`Hours on ${dayLong(d.date)}`}
                  value={hours[d.date] ?? showHours(d.min).replace(/\.0$/, "")}
                  onChange={(e) => setHours((h) => ({ ...h, [d.date]: e.target.value }))}
                  className="h-10 w-20 flex-none px-2.5 text-right"
                />
                <span className="text-xs text-muted-foreground">h</span>
                <button
                  type="button"
                  aria-label={`Leave out ${dayLong(d.date)}`}
                  onClick={() => setRemoved((r) => new Set(r).add(d.date))}
                  className="flex size-9 flex-none cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-surface2 hover:text-ink"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No days in that range{weekends ? "" : " (weekends are left out)"}.</p>
        )}
        {removed.size ? (
          <button type="button" onClick={() => setRemoved(new Set())} className="self-start pt-1 text-xs font-bold text-muted-foreground underline underline-offset-2">
            Put back the {removed.size} day{removed.size === 1 ? "" : "s"} left out
          </button>
        ) : null}
      </section>

      <label className="flex min-w-0 flex-col gap-1.5 rounded-3xl bg-surface p-4 text-xs font-bold">
        Note (optional)
        <textarea
          name="note"
          rows={2}
          placeholder="Anything the approver should know"
          className="min-w-0 rounded-md border border-line bg-surface2 px-3.5 py-2.5 text-base font-medium outline-none focus-visible:border-sel focus-visible:ring-2 focus-visible:ring-sel-soft"
        />
      </label>

      <SubmitButton className="h-13 text-base" disabled={!days.length || !typeId}>
        {type?.autoApprove ? "Add Leave" : "Ask for Leave"}
      </SubmitButton>
      <p className="-mt-2 text-center text-xs text-muted-foreground">
        {type?.autoApprove ? "This kind is approved straight away and goes on your timesheets." : "An admin approves it, then it goes on your timesheets. You'll get an email."}
      </p>
    </form>
  )
}

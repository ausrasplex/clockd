"use client"

import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { TimePicker } from "@/components/ui/time-picker"
import { cn } from "cn"
import { toast } from "sonner"
import { AlertCircle, ArrowDown, CalendarClock, ArrowUp, Check, ChevronDown, Copy, FileText, Loader2, Plus, Send, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { addDays, computePeriod, dayLong, hoursLabel, isWeekend, parseHours, parseTime, periodDates, periodRange, periodWord, showHours, weekday, type DayIn, paidMin } from "@/lib/hours"
import type { DayState, EditorSetup, EntryState } from "./types"
import { Pick } from "@/components/ui/pick"

// The week, one card per day. Mon–Fri always show; Saturday and Sunday are optional.
// Workers' changes save as they type (a day at a time). Admins edit the lot and save once, with a reason.

const ADDONS = [
  { id: "travel", label: "Travel" },
  { id: "meal", label: "Meal Allowance" },
  { id: "leave", label: "Sick / Leave" },
]
const TONES = ["bg-a1", "bg-a2", "bg-a3"]
const DAY = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]

let keySeq = 0
const newKey = () => `n${++keySeq}`

type Props = {
  setup: EditorSetup
  sendTo?: string
  /** Worker: saves a day as it changes. */
  saveDay?: (sheetId: string, day: DayState) => Promise<{ ok?: true; error?: string }>
  /** Worker: the Send button. */
  send?: (sheetId: string) => Promise<{ error?: string } | void>
  /** Admin: saves every day at once, with a reason. */
  adminSave?: (sheetId: string, days: DayState[], reason: string, emailPayroll: boolean, tellWorker: boolean) => Promise<{ error?: string } | void>
  initialOpen?: string | null
  /** Worker: "still taking it" for this period's leave, and "not taking it" for one day. */
  confirmLeave?: (sheetId: string) => Promise<{ ok?: true; error?: string }>
  dropLeaveDay?: (sheetId: string, date: string) => Promise<{ ok?: true; error?: string }>
}

export function WeekEditor({ setup, sendTo, saveDay, send, adminSave, initialOpen, confirmLeave, dropLeaveDay }: Props) {
  const dates = periodDates({ start: setup.periodStart, days: setup.periodDays })
  const word = periodWord(setup.periodDays)
  const split = setup.periodDays > 7
  const [days, setDays] = useState<Record<string, DayState>>(() => Object.fromEntries(setup.days.map((d) => [d.date, d])))
  const [open, setOpen] = useState<string | null>(initialOpen ?? null)
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const admin = !!adminSave
  const [changed, setChanged] = useState(false)
  const [changingLeave, setChangingLeave] = useState(false)
  const [leaveBusy, startLeave] = useTransition()

  const totals = useMemo(() => {
    const ins: DayIn[] = Object.values(days).map((d) => ({
      date: d.date,
      breakMin: d.breakMin,
      entries: d.entries.map((e) => ({
        startMin: parseTime(e.start),
        finishMin: parseTime(e.finish),
        normalMin: parseHours(e.normal) ?? 0,
        otMin: parseHours(e.ot) ?? 0,
        ot2Min: parseHours(e.ot2) ?? 0,
      })),
      holidayMin: d.holiday?.min ?? 0,
    }))
    return computePeriod(setup.mode, ins, setup.rules, setup.breaks)
  }, [days, setup.mode, setup.rules, setup.breaks])
  const dayTotal = (date: string) => totals.days.find((d) => d.date === date)

  function update(date: string, fn: (d: DayState) => DayState) {
    setDays((all) => {
      const cur = all[date] ?? { date, breakMin: setup.breaks && setup.mode === "HOURS" ? setup.defaultBreakMin : 0, notes: "", addons: [], entries: [] }
      const next = fn(cur)
      if (saveDay) queueSave(next)
      return { ...all, [date]: next }
    })
    setChanged(true)
  }

  function queueSave(day: DayState) {
    clearTimeout(timers.current[day.date])
    setSaving("saving")
    timers.current[day.date] = setTimeout(async () => {
      const res = await saveDay!(setup.sheetId, day)
      if (res?.error) {
        setSaving("error")
        toast.error(res.error)
      } else setSaving("saved")
    }, 700)
  }

  // save anything still waiting before the page is left
  useEffect(() => {
    const t = timers.current
    return () => Object.values(t).forEach(clearTimeout)
  }, [])

  function startDay(date: string) {
    if (!days[date]?.entries.length) update(date, (d) => ({ ...d, entries: d.entries.length ? d.entries : [blankEntry(lastJob(days, date))] }))
    setOpen(date)
  }

  /**
   * Copy Last Week: fills this period's empty days from the period before, same weekdays. Jobs, times, breaks and
   * allowances come across; leave and notes don't (they're one-offs).
   */
  function copyPrevious() {
    const prev = setup.previous
    if (!prev) return
    const byDate = new Map(prev.days.map((d) => [d.date, d]))
    let n = 0
    for (const date of dates) {
      if (days[date]?.entries.length || days[date]?.addons.length || days[date]?.leave || days[date]?.holiday?.min) continue
      let src = addDays(date, -prev.periodDays)
      while (src >= setup.periodStart) src = addDays(src, -prev.periodDays) // a fortnight after a week: both weeks copy it
      const from = byDate.get(src)
      if (!from?.entries.length || from.addons.includes("leave")) continue
      update(date, (d) => ({ ...d, breakMin: from.breakMin, addons: from.addons.filter((a) => a !== "leave"), entries: from.entries.map((e) => ({ ...e, key: newKey() })) }))
      n++
    }
    toast[n ? "success" : "message"](n ? `Copied ${n} day${n === 1 ? "" : "s"}. Change anything that's different.` : `Nothing to copy from last ${word}.`)
  }

  const leaveDates = dates.filter((d) => days[d]?.leave)
  const leaveMin = leaveDates.reduce((t, d) => t + (days[d]?.leave?.min ?? 0), 0)
  const unpaidMin = leaveDates.reduce((t, d) => t + (days[d]?.leave?.unpaid ? days[d]!.leave!.min : 0), 0)
  const leaveToConfirm = leaveDates.filter((d) => !days[d]?.leave?.confirmed)
  const holidayDates = dates.filter((d) => days[d]?.holiday)
  const holidayMin = holidayDates.reduce((t, d) => t + (days[d]?.holiday?.min ?? 0), 0)

  function doConfirmLeave() {
    if (!confirmLeave) return
    startLeave(async () => {
      const res = await confirmLeave(setup.sheetId)
      if (res?.error) return void toast.error(res.error)
      setDays((all) => Object.fromEntries(Object.entries(all).map(([k, d]) => [k, d.leave ? { ...d, leave: { ...d.leave, confirmed: true } } : d])))
      setChangingLeave(false)
      toast.success("Leave confirmed.")
    })
  }

  function doDropLeave(date: string) {
    if (!dropLeaveDay || !window.confirm(`Not taking the leave on ${dayLong(date)}? It comes off this timesheet and your request.`)) return
    startLeave(async () => {
      const res = await dropLeaveDay(setup.sheetId, date)
      if (res?.error) return void toast.error(res.error)
      setDays((all) => {
        const d = all[date]
        if (!d) return all
        const rest = { ...d, leave: undefined }
        const empty = !rest.entries.length && !rest.notes && !rest.addons.length
        const next = { ...all }
        if (empty) delete next[date]
        else next[date] = rest
        return next
      })
    })
  }

  function copyYesterday(date: string) {
    const prev = dates.slice(0, dates.indexOf(date)).reverse().find((d) => days[d]?.entries.length)
    if (!prev) return toast(`Nothing earlier this ${word} to copy.`)
    const p = days[prev]
    update(date, (d) => ({ ...d, breakMin: p.breakMin, addons: [...p.addons], entries: p.entries.map((e) => ({ ...e, key: newKey() })) }))
  }

  const filled = dates.filter((d) => days[d]?.entries.length)

  /** Paid hours, paid leave included, in the week starting on this Monday (a fortnight's Week 1 or Week 2). */
  const weekTotal = (monday: string) => totals.days.filter((d) => d.date >= monday && d.date <= addDays(monday, 6)).reduce((x, d) => x + d.workedMin + d.holidayMin, 0) +
    leaveDates.filter((d) => d >= monday && d <= addDays(monday, 6) && !days[d]?.leave?.unpaid).reduce((x, d) => x + (days[d]?.leave?.min ?? 0), 0)

  function renderDay(date: string) {
    const d = days[date]
    const isOpen = open === date
    const t = dayTotal(date)
    const weekend = isWeekend(date)
    if (isOpen && d) {
      return (
        <DayEditor
          key={date}
          day={d}
          setup={setup}
          total={t?.workedMin ?? 0}
          ot={t?.otMin ?? 0}
          onChange={(fn) => update(date, fn)}
          onClose={() => setOpen(null)}
          onCopy={weekday(date) > 0 ? () => copyYesterday(date) : undefined}
        />
      )
    }
    if (d?.entries.length) {
      return (
        <button
          key={date}
          type="button"
          onClick={() => setOpen(date)}
          className="lift flex cursor-pointer items-center gap-3 rounded-xl bg-surface px-3.5 py-3 text-left"
        >
          <DateBadge date={date} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-bold">{d.entries.map((e) => e.jobLabel || "No job").join(", ")}</span>
            <span className="truncate text-xs text-muted-foreground">{summary(d, setup, t?.otMin ?? 0)}</span>
            <OverNotice worked={t?.workedMin ?? 0} usual={setup.dayNoticeMin} short />
            {d.leave ? (
              <span className="mt-0.5 self-start rounded-full bg-t1 px-2 py-0.5 text-[11px] font-bold text-on-a">
                + {d.leave.type} {showHours(d.leave.min)}h{d.leave.confirmed ? "" : " · to confirm"}
              </span>
            ) : null}
            {d.holiday ? (
              <span className="mt-0.5 self-start rounded-full bg-t2 px-2 py-0.5 text-[11px] font-bold text-on-a">
                Worked on a public holiday · {d.holiday.name}
                {d.holiday.min ? ` (+ ${showHours(d.holiday.min)}h)` : ""}
              </span>
            ) : null}
          </span>
          <span className="text-[15px] font-extrabold tabular-nums">{hoursLabel(t?.workedMin ?? 0)}</span>
        </button>
      )
    }
    if (d?.holiday && !d.entries.length) {
      // a public holiday (for their state): its hours fill in; tapping it adds hours worked on the day
      return (
        <button key={date} type="button" onClick={() => startDay(date)} className="lift flex cursor-pointer items-center gap-3 rounded-xl bg-t2 px-3.5 py-3 text-left">
          <DateBadge date={date} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-bold">{d.holiday.name}</span>
            <span className="truncate text-xs text-muted-foreground">Public holiday{d.leave ? ` · ${d.leave.type} ${showHours(d.leave.min)}h` : ""} · tap if you worked</span>
          </span>
          <span className="text-[15px] font-extrabold tabular-nums">{d.holiday.min ? hoursLabel(d.holiday.min) : "–"}</span>
        </button>
      )
    }
    if (d?.leave && !d.entries.length) {
      // a day of leave (from a request): its type and hours, and whether it's been confirmed
      const card = (
        <>
          <DateBadge date={date} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-bold">{d.leave.type}</span>
            <span className="truncate text-xs text-muted-foreground">{d.leave.unpaid ? "Unpaid leave" : "Leave"} · {d.leave.confirmed ? "confirmed" : "confirm it's still on"}</span>
          </span>
          <span className={cn("text-[15px] font-extrabold tabular-nums", d.leave.unpaid && "text-muted-foreground")}>{hoursLabel(d.leave.min)}</span>
        </>
      )
      return changingLeave && dropLeaveDay ? (
        <div key={date} className="flex items-center gap-3 rounded-xl bg-t1 px-3.5 py-3">
          {card}
          <Button size="sm" variant="destructive" className="flex-none bg-surface" disabled={leaveBusy} onClick={() => doDropLeave(date)}>
            Not Taking It
          </Button>
        </div>
      ) : (
        <button key={date} type="button" onClick={() => setOpen(date)} className="lift flex cursor-pointer items-center gap-3 rounded-xl bg-t1 px-3.5 py-3 text-left">
          {card}
        </button>
      )
    }
    if (d && (d.addons.length || d.notes)) {
      // no hours, but an allowance or a note (or the old Sick / Leave tick): shown as a day of its own
      const leave = d.addons.includes("leave")
      return (
        <button
          key={date}
          type="button"
          onClick={() => setOpen(date)}
          className={cn("lift flex cursor-pointer items-center gap-3 rounded-xl px-3.5 py-3 text-left", leave ? "bg-t1" : "bg-surface")}
        >
          <DateBadge date={date} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-bold">{d.addons.map((a) => ADDONS.find((x) => x.id === a)?.label ?? a).join(", ") || "Note"}</span>
            <span className="truncate text-xs text-muted-foreground">{d.notes || "No hours"}</span>
          </span>
          <span className="text-[15px] font-extrabold text-muted-foreground">–</span>
        </button>
      )
    }
    return (
      <div key={date} className="flex items-stretch gap-2 rounded-xl border-2 border-dashed border-[color-mix(in_srgb,var(--ink)_14%,transparent)] hover:bg-surface">
        {/* weekends (and admins' edits) have no Leave button after it, so the + needs its own space on the right */}
        <button
          type="button"
          onClick={() => startDay(date)}
          className={cn("flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-3 pl-3.5 text-left", !(!weekend && saveDay) && "pr-3.5")}
        >
          <DateBadge date={date} plain />
          <span className="flex-1 truncate text-sm font-bold text-muted-foreground">{weekend ? "Add hours (optional)" : "Add hours"}</span>
          <Plus className="size-5 flex-none text-muted-foreground" />
        </button>
        {!weekend && saveDay ? (
          <a
            href={`/leave/new?from=${date}&back=week`}
            aria-label={`Apply for leave on ${dayLong(date)}`}
            className="mr-2.5 flex h-9 flex-none items-center self-center rounded-full border border-outline bg-surface px-3 text-xs font-bold text-muted-foreground hover:text-ink"
          >
            Leave
          </a>
        ) : null}
      </div>
    )
  }

  const sendBar = useSendBar({
    sheetId: setup.sheetId,
    sendTo,
    send,
    waiting: saving === "saving",
    disabled: !filled.length && !leaveDates.length && !holidayMin,
    word,
    opensOn: setup.planned?.startsOn,
    held: leaveToConfirm.length ? "Confirm your leave above first" : undefined,
  })
  const nothingYet = !dates.some((d) => days[d]?.entries.length || days[d]?.addons.length || days[d]?.leave)
  return (
    <div className="flex flex-col gap-3">
      {setup.planned ? (
        <p className="flex items-start gap-2 rounded-xl bg-t1 px-3.5 py-3 text-[13px] leading-snug font-semibold text-on-a">
          <CalendarClock className="mt-px size-4 flex-none" />
          <span>
            Planning ahead: fill in your roster or leave now. You can send it once it starts on {dayLong(setup.planned.startsOn)}.
          </span>
        </p>
      ) : null}
      {leaveDates.length && confirmLeave ? (
        <section className={cn("flex flex-col gap-2.5 rounded-xl px-3.5 py-3", leaveToConfirm.length ? "bg-t1" : "bg-surface")}>
          <p className="text-[13px] leading-snug font-semibold text-on-a">
            {leaveToConfirm.length ? (
              <>
                Leave this {word}: {leaveSummary(leaveDates.map((d) => ({ date: d, type: days[d]!.leave!.type })))} · {showHours(leaveMin)}h. Still taking it?
              </>
            ) : (
              <>
                <Check className="mr-1 inline size-4 align-[-3px]" />
                Leave confirmed: {showHours(leaveMin)}h this {word}.
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {leaveToConfirm.length ? (
              <Button size="sm" disabled={leaveBusy} onClick={doConfirmLeave}>
                {leaveBusy ? <Loader2 className="animate-spin" /> : <Check />}
                Confirm
              </Button>
            ) : null}
            <Button size="sm" variant="outline" className="bg-surface" onClick={() => setChangingLeave((x) => !x)}>
              {changingLeave ? "Done" : "Change Days"}
            </Button>
          </div>
        </section>
      ) : null}
      {setup.previous && nothingYet && saveDay ? (
        <Button variant="outline" className="h-12 border-dashed" onClick={copyPrevious}>
          <Copy />
          Copy Last {word === "fortnight" ? "Fortnight" : "Week"}
        </Button>
      ) : null}
      {dates.map((date, i) => (
        <Fragment key={date}>
          {split && i % 7 === 0 ? <WeekHead n={i / 7 + 1} start={date} totalMin={weekTotal(date)} /> : null}
          {renderDay(date)}
        </Fragment>
      ))}

      <div className="sticky bottom-[76px] z-10 mt-2 flex flex-col gap-3 rounded-3xl bg-surface p-4 shadow-[0_-8px_24px_rgba(31,28,59,0.08)] desk:bottom-4">
        <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-2">
          <span className="flex flex-none flex-col">
            <span className="text-xs font-bold whitespace-nowrap text-muted-foreground">{split ? "Fortnight" : "Week"} total</span>
            <span className="text-[26px] leading-tight font-extrabold tabular-nums">{hoursLabel(paidMin({ totalMin: totals.totalMin, leaveMin, unpaidMin }))}</span>
          </span>
          {sendBar.buttons}
        </div>
        <div className="-mt-2 flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            {filled.length} {filled.length === 1 ? "day" : "days"} · {showHours(totals.otMin)}h overtime{holidayMin ? ` · ${showHours(holidayMin)}h public holiday` : ""}{leaveMin > unpaidMin ? ` · ${showHours(leaveMin - unpaidMin)}h leave` : ""}{unpaidMin ? ` · ${showHours(unpaidMin)}h unpaid leave (not in total)` : ""}
          </span>
          {saveDay ? (
            <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground" aria-live="polite">
              {saving === "saving" ? <Loader2 className="size-3.5 animate-spin" /> : saving === "saved" ? <Check className="size-3.5" /> : null}
              {saving === "saving" ? "Saving" : saving === "saved" ? "Saved" : saving === "error" ? "Not saved" : "Saves as you go"}
            </span>
          ) : null}
        </div>
        {sendBar.below}
        {admin ? <AdminBar sheetId={setup.sheetId} days={days} changed={changed} save={adminSave!} /> : null}
      </div>
    </div>
  )
}

/** Preview and Send sit beside the total; the "are you sure" line and where it goes sit underneath. */
function useSendBar({
  sheetId,
  sendTo,
  send,
  waiting,
  disabled,
  word,
  opensOn,
  held,
}: {
  sheetId: string
  sendTo?: string
  send: Props["send"]
  waiting: boolean
  disabled: boolean
  word: string
  opensOn?: string // planned ahead: Send stays off until this day
  held?: string // something to do first (confirm leave): Send stays off and this says why
}) {
  const [pending, start] = useTransition()
  const [confirm, setConfirm] = useState(false)
  if (!send) return { buttons: null, below: null }
  const buttons = (
    <div className="ml-auto flex flex-none gap-1.5">
      {confirm ? (
        <Button variant="outline" className="gap-1.5 px-2.5" onClick={() => setConfirm(false)} disabled={pending}>
          Not Yet
        </Button>
      ) : (
        <Button
          variant="outline"
          className="gap-1.5 px-2.5"
          disabled={disabled || waiting}
          title={waiting ? "Saving…" : `Preview this ${word} as a PDF`}
          // the latest saved version, opened in a new tab (phones open their PDF viewer)
          onClick={() => window.open(`/api/timesheets/${sheetId}/pdf?preview=1&at=${Date.now()}`, "_blank", "noopener")}
        >
          <FileText />
          Preview
        </Button>
      )}
      <Button
        className="gap-1.5 px-3"
        disabled={disabled || pending || waiting || !!opensOn || !!held}
        title={opensOn ? `You can send this once it starts on ${dayLong(opensOn)}` : confirm ? undefined : `Send this ${word}`}
        onClick={() => {
          if (!confirm) return setConfirm(true)
          start(async () => {
            const res = await send(sheetId)
            if (res && "error" in res && res.error) toast.error(res.error)
          })
        }}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Send className="text-a3" />}
        {confirm ? "Yes, Send" : "Send"}
      </Button>
    </div>
  )
  const below = confirm ? (
    <p className="rounded-xl bg-t3 px-3.5 py-3 text-sm font-semibold">
      Send this {word} to {sendTo || "payroll"}? It locks once sent; an admin can still change it.
    </p>
  ) : held && !opensOn ? (
    <p className="-mt-1 text-center text-xs font-semibold text-muted-foreground">{held}</p>
  ) : opensOn ? (
    <p className="-mt-1 text-center text-xs text-muted-foreground">Can be sent from {dayLong(opensOn)}</p>
  ) : sendTo ? (
    <p className="-mt-1 text-center text-xs text-muted-foreground">Goes to {sendTo}</p>
  ) : null
  return { buttons, below }
}

function AdminBar({ sheetId, days, changed, save }: { sheetId: string; days: Record<string, DayState>; changed: boolean; save: NonNullable<Props["adminSave"]> }) {
  const [reason, setReason] = useState("")
  const [emailPayroll, setEmailPayroll] = useState(true)
  const [tell, setTell] = useState(true)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        Reason for the change (they see this)
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Site sign-out sheet shows a 3:30 pm finish"
          className="h-12 rounded-md border border-line bg-surface2 px-3.5 text-base font-medium outline-none focus-visible:border-sel focus-visible:ring-2 focus-visible:ring-sel-soft"
        />
      </label>
      <label className="flex items-center gap-2.5 text-[13px] font-semibold">
        <input type="checkbox" checked={emailPayroll} onChange={(e) => setEmailPayroll(e.target.checked)} className="size-[18px] accent-primary" />
        Email payroll the corrected timesheet, marked AMENDED
      </label>
      <label className="flex items-center gap-2.5 text-[13px] font-semibold">
        <input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} className="size-[18px] accent-primary" />
        Tell them it was changed
      </label>
      <Button
        disabled={!changed || !reason.trim() || pending}
        onClick={() =>
          start(async () => {
            const res = await save(sheetId, Object.values(days), reason.trim(), emailPayroll, tell)
            if (res && "error" in res && res.error) toast.error(res.error)
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : null}
        Save Changes
      </Button>
    </div>
  )
}

function WeekHead({ n, start, totalMin }: { n: number; start: string; totalMin: number }) {
  return (
    <h2 className="mt-2 flex items-baseline justify-between px-1 text-xs font-extrabold tracking-[0.06em] text-muted-foreground uppercase first:mt-0">
      <span>
        Week {n} · {periodRange({ start, days: 7 })}
      </span>
      <span className="tabular-nums">{hoursLabel(totalMin)}</span>
    </h2>
  )
}

function DateBadge({ date, plain }: { date: string; plain?: boolean }) {
  return (
    <span className={cn("flex w-11 flex-none flex-col items-center rounded-md py-1.5", !plain && "bg-surface2")}>
      <span className="text-[11px] font-bold text-muted-foreground">{DAY[weekday(date)]}</span>
      <span className="text-[17px] font-extrabold">{Number(date.slice(8))}</span>
    </span>
  )
}

function summary(d: DayState, setup: EditorSetup, otMin: number) {
  if (setup.mode === "TOTALS") {
    const n = d.entries.reduce((t, e) => t + (parseHours(e.normal) ?? 0), 0)
    const o = d.entries.reduce((t, e) => t + (parseHours(e.ot) ?? 0), 0)
    const o2 = setup.rules.split ? d.entries.reduce((t, e) => t + (parseHours(e.ot2) ?? 0), 0) : 0
    if (setup.rules.split) return [`${showHours(n)} normal`, o ? `${showHours(o)} at 1.5×` : "", o2 ? `${showHours(o2)} at 2×` : ""].filter(Boolean).join(" · ")
    return `${showHours(n)} normal${o ? ` · ${showHours(o)} overtime` : ""}`
  }
  const starts = d.entries.map((e) => parseTime(e.start)).filter((x): x is number => x != null)
  const finishes = d.entries.map((e) => parseTime(e.finish)).filter((x): x is number => x != null)
  const range = starts.length && finishes.length ? `${fmt(Math.min(...starts))} – ${fmt(Math.max(...finishes))}` : "Times to fill in"
  return [range, setup.breaks && d.breakMin ? `${d.breakMin} min break` : "", otMin ? `${showHours(otMin)}h overtime` : ""].filter(Boolean).join(" · ")
}
const fmt = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`

function blankEntry(job?: { jobId: string | null; jobLabel: string }): EntryState {
  return { key: newKey(), jobId: job?.jobId ?? null, jobLabel: job?.jobLabel ?? "", start: "", finish: "", normal: "", ot: "", ot2: "" }
}

/** The job used most recently before this day, to start a new day on. */
function lastJob(days: Record<string, DayState>, date: string) {
  const before = Object.values(days)
    .filter((d) => d.date < date && d.entries.length)
    .sort((a, b) => b.date.localeCompare(a.date))[0]
  const e = before?.entries.at(-1)
  return e ? { jobId: e.jobId, jobLabel: e.jobLabel } : undefined
}

/**
 * "Over your usual 8h": a gentle heads-up when a day adds up to more than Settings' daily notice.
 * Not a limit: overtime is fine; it's there so a typo (9 instead of 3) doesn't slip through.
 */
/** "Annual Leave Mon 14 – Wed 16", or a list when the types differ. */
function leaveSummary(days: { date: string; type: string }[]) {
  const f = (d: string) => new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)).replace(",", "")
  const types = [...new Set(days.map((d) => d.type))]
  const span = days.length === 1 ? f(days[0].date) : `${f(days[0].date)} – ${f(days[days.length - 1].date)}`
  return types.length === 1 ? `${types[0]} ${span}` : `${types.join(", ")} (${span})`
}

function OverNotice({ worked, usual, short }: { worked: number; usual: number | null; short?: boolean }) {
  if (!usual || worked <= usual) return null
  const by = showHours(worked - usual).replace(/\.0$/, "")
  const limit = showHours(usual).replace(/\.0$/, "")
  if (short) {
    return (
      <span className="mt-0.5 flex items-center gap-1 text-xs font-bold text-[color-mix(in_srgb,#b45309_85%,var(--ink))]">
        <AlertCircle className="size-3.5 flex-none" />
        <span className="truncate">
          Over your usual {limit}h by {by}h
        </span>
      </span>
    )
  }
  return (
    <p role="status" className="flex items-start gap-2 rounded-xl bg-t2 px-3 py-2.5 text-[13px] leading-snug font-semibold text-on-a">
      <AlertCircle className="mt-px size-4 flex-none" />
      <span>
        {showHours(worked)}h is {by}h over your usual {limit}h. That&apos;s fine if you worked overtime; just check the hours are right.
      </span>
    </p>
  )
}

function DayEditor({
  day,
  setup,
  total,
  ot,
  onChange,
  onClose,
  onCopy,
}: {
  day: DayState
  setup: EditorSetup
  total: number
  ot: number
  onChange: (fn: (d: DayState) => DayState) => void
  onClose: () => void
  onCopy?: () => void
}) {
  const hours = setup.mode === "HOURS"
  const split = !!setup.rules.split
  // moves a job up (-1) or down (+1) within the day; the order is kept as entered, in the email and PDF too
  const move = (from: number, by: -1 | 1) =>
    onChange((d) => {
      const to = from + by
      if (to < 0 || to >= d.entries.length) return d
      const entries = [...d.entries]
      ;[entries[from], entries[to]] = [entries[to], entries[from]]
      return { ...d, entries }
    })
  const setEntry = (key: string, patch: Partial<EntryState>) => onChange((d) => ({ ...d, entries: d.entries.map((e) => (e.key === key ? { ...e, ...patch } : e)) }))
  const entryHours = (e: EntryState) => {
    if (!hours) return (parseHours(e.normal) ?? 0) + (parseHours(e.ot) ?? 0) + (split ? (parseHours(e.ot2) ?? 0) : 0)
    const s = parseTime(e.start)
    const f = parseTime(e.finish)
    return s != null && f != null ? (f >= s ? f - s : f + 1440 - s) : 0
  }

  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-surface p-4 ring-2 ring-a1" aria-label={dayLong(day.date)}>
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-base font-extrabold">{dayLong(day.date)}</h2>
        <span className="rounded-full bg-a3 px-2.5 py-1 text-xs font-extrabold text-on-a tabular-nums">{hoursLabel(total)}</span>
        <Button variant="ghost" size="icon-sm" aria-label="Close this day" onClick={onClose}>
          <ChevronDown className="rotate-180" />
        </Button>
      </div>

      <OverNotice worked={total} usual={setup.dayNoticeMin} />
      {day.holiday ? (
        <p className="rounded-xl bg-t2 px-3.5 py-2.5 text-[13px] leading-snug font-semibold text-on-a">
          {day.holiday.name} is a public holiday{day.holiday.min ? ` (${showHours(day.holiday.min)}h filled in)` : ""}. Hours you add here are marked as worked on a public holiday.
        </p>
      ) : null}

      {day.entries.map((e, i) => (
        <div key={e.key} className="flex flex-col gap-2.5 rounded-xl bg-surface2 p-3">
          <div className="flex items-center gap-2">
            <span className={cn("flex size-[26px] flex-none items-center justify-center rounded-full text-xs font-extrabold text-on-a", TONES[i % 3])}>{i + 1}</span>
            <span className="flex-1 text-[13px] font-extrabold">Job {i + 1}</span>
            <span className="text-[13px] font-extrabold tabular-nums">{hoursLabel(entryHours(e))}</span>
            {day.entries.length > 1 ? (
              <span className="flex">
                <Button variant="ghost" size="icon-sm" aria-label={`Move job ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={`Move job ${i + 1} down`} disabled={i === day.entries.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown />
                </Button>
              </span>
            ) : null}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove job ${i + 1}`}
              onClick={() => onChange((d) => ({ ...d, entries: d.entries.filter((x) => x.key !== e.key) }))}
            >
              <X />
            </Button>
          </div>
          <JobPicker entry={e} jobs={setup.jobs} onPick={(jobId, jobLabel) => setEntry(e.key, { jobId, jobLabel })} />
          <div className="grid grid-cols-2 gap-2">
            {hours ? (
              <>
                <Field label="Start">
                  <TimePicker value={e.start} onChange={(v) => setEntry(e.key, { start: v })} look="row" placeholder="Start" aria-label="Start" />
                </Field>
                <Field label="Finish">
                  <TimePicker value={e.finish} onChange={(v) => setEntry(e.key, { finish: v })} look="row" placeholder="Finish" aria-label="Finish" />
                </Field>
              </>
            ) : (
              <>
                <Field label="Normal hours">
                  <input inputMode="decimal" placeholder="0" value={e.normal} onChange={(x) => setEntry(e.key, { normal: x.target.value })} className={INPUT} />
                </Field>
                {split ? (
                  <div className="col-span-2 grid grid-cols-2 gap-2 sm:col-span-1">
                    <Field label="Overtime 1.5×">
                      <input inputMode="decimal" placeholder="0" value={e.ot} onChange={(x) => setEntry(e.key, { ot: x.target.value })} className={INPUT} />
                    </Field>
                    <Field label="Overtime 2×">
                      <input inputMode="decimal" placeholder="0" value={e.ot2} onChange={(x) => setEntry(e.key, { ot2: x.target.value })} className={INPUT} />
                    </Field>
                  </div>
                ) : (
                  <Field label="Overtime hours">
                    <input inputMode="decimal" placeholder="0" value={e.ot} onChange={(x) => setEntry(e.key, { ot: x.target.value })} className={INPUT} />
                  </Field>
                )}
              </>
            )}
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() => onChange((d) => ({ ...d, entries: [...d.entries, blankEntry()] }))}
        className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[color-mix(in_srgb,var(--ink)_14%,transparent)] text-sm font-bold hover:bg-surface2"
      >
        <Plus className="size-[18px]" />
        Add {day.entries.length ? "Another" : "a"} Job
      </button>

      {hours && setup.breaks ? (
        <label className="flex items-center gap-3">
          <span className="flex flex-1 flex-col">
            <span className="text-[13px] font-extrabold">Break for the day</span>
            <span className="text-xs text-muted-foreground">Taken off the day&apos;s total</span>
          </span>
          <Pick
            value={String(day.breakMin)}
            aria-label="Break for the day"
            className="w-36"
            options={[0, 15, 20, 30, 45, 60, 90].concat(BREAKS_EXTRA(day.breakMin)).map((m) => ({ value: String(m), label: m ? `${m} min` : "No break" }))}
            onValueChange={(v) => onChange((d) => ({ ...d, breakMin: Number(v) }))}
          />
        </label>
      ) : null}

      <div className="flex flex-col gap-2">
        <span className="text-xs font-bold text-muted-foreground">Add-ons</span>
        <div className="flex flex-wrap gap-2">
          {ADDONS.filter((a) => a.id !== "leave" || day.addons.includes("leave")).map((a) => {
            const on = day.addons.includes(a.id)
            return (
              <button
                key={a.id}
                type="button"
                aria-pressed={on}
                onClick={() => onChange((d) => ({ ...d, addons: on ? d.addons.filter((x) => x !== a.id) : [...d.addons, a.id] }))}
                className={cn("min-h-9 cursor-pointer rounded-full px-3.5 text-[13px] font-bold", on ? "bg-primary text-primary-foreground" : "border border-outline bg-surface hover:bg-surface2")}
              >
                {a.label}
              </button>
            )
          })}
        </div>
      </div>

      <Field label="Notes">
        <textarea rows={2} value={day.notes} onChange={(x) => onChange((d) => ({ ...d, notes: x.target.value }))} className={cn(INPUT, "h-auto resize-none py-2.5")} />
      </Field>

      {ot ? <p className="text-xs font-semibold text-muted-foreground">{showHours(ot)}h of this day counts as overtime.</p> : null}

      <div className="flex gap-2">
        {onCopy ? (
          <Button variant="outline" className="flex-1" onClick={onCopy}>
            <Copy />
            Copy the Day Before
          </Button>
        ) : null}
        <Button variant="secondary" className="flex-1" onClick={onClose}>
          Done
        </Button>
      </div>
    </section>
  )
}

const BREAKS_EXTRA = (m: number) => ([0, 15, 20, 30, 45, 60, 90].includes(m) ? [] : [m])

const INPUT =
  "h-12 w-full min-w-0 rounded-md border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] bg-surface px-3 text-base text-ink outline-none focus-visible:border-sel focus-visible:ring-2 focus-visible:ring-sel-soft"

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
      {label}
      {children}
    </label>
  )
}

/** Pick from the job list, or type one in when it isn't there. */
function JobPicker({ entry, jobs, onPick }: { entry: EntryState; jobs: EditorSetup["jobs"]; onPick: (jobId: string | null, label: string) => void }) {
  const [typing, setTyping] = useState(!entry.jobId && (!!entry.jobLabel || !jobs.length))
  if (typing || !jobs.length) {
    return (
      <Field label="Job / site">
        <span className="flex gap-2">
          <input value={entry.jobLabel} onChange={(x) => onPick(null, x.target.value)} placeholder="Job number or site" className={INPUT} />
          {jobs.length ? (
            <Button variant="outline" size="sm" onClick={() => setTyping(false)}>
              List
            </Button>
          ) : null}
        </span>
      </Field>
    )
  }
  return (
    <Field label="Job / site">
      <Pick
        value={entry.jobId ?? ""}
        placeholder="Choose a job…"
        aria-label="Job or site"
        options={[{ value: "", label: "Choose a job…" }, ...jobs.map((j) => ({ value: j.id, label: j.label })), { value: "__other", label: "Not listed: type it in" }]}
        onValueChange={(v) => {
          if (v === "__other") return setTyping(true)
          const j = jobs.find((j) => j.id === v)
          onPick(j?.id ?? null, j?.label ?? "")
        }}
      />
    </Field>
  )
}

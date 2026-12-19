import { Trash2, Unlink } from "lucide-react"
import { Input } from "@/components/ui/input"
import { DatePicker } from "@/components/ui/date-picker"
import { Panel } from "@/components/shell/page-header"
import { Pick } from "@/components/ui/pick"
import { db } from "@/lib/db"
import { addDays, dayLong, fromDb, today, toDb } from "@/lib/hours"
import { when } from "@/lib/email-html"
import type { SettingsRow } from "@/lib/settings"
import { STATES, statesLabel } from "@/lib/holidays-parse"
import { ActionButton, ActionForm, RowMenu, SubmitButton } from "../forms"
import { addHoliday, refreshHolidaysNow, removeHoliday, removeSource, restoreHoliday, saveHolidaySettings } from "./holiday-actions"
import { AddSource } from "./holiday-source"

const ORIGIN: Record<string, string> = { builtin: "Built-in", ical: "Calendar", manual: "Added by hand" }
const stateOptions = STATES.map((s) => ({ value: s.code, label: `${s.code} · ${s.name}` }))

function StateTicks({ prefix }: { prefix: string }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      <label className="flex items-center gap-2 text-[13px] font-semibold">
        <input type="checkbox" name={`${prefix}all`} className="size-[18px] accent-primary" />
        All states
      </label>
      {STATES.map((s) => (
        <label key={s.code} className="flex items-center gap-2 text-[13px] font-semibold">
          <input type="checkbox" name={`${prefix}${s.code}`} className="size-[18px] accent-primary" />
          {s.code}
        </label>
      ))}
    </div>
  )
}

/**
 * Settings › Public Holidays: on or off, the default state and each person's (admins only set these), where the list
 * comes from (the built-in calendar, iCal links), the next year's days, and adding or deleting days.
 */
export async function HolidaysPanel({ s }: { s: SettingsRow }) {
  const now = today()
  const [people, upcoming, hidden, sources] = await Promise.all([
    db.user.findMany({ where: { active: true }, select: { id: true, name: true, state: true }, orderBy: { name: "asc" } }),
    db.publicHoliday.findMany({ where: { hidden: false, date: { gte: toDb(now), lte: toDb(addDays(now, 366)) } }, orderBy: [{ date: "asc" }, { name: "asc" }], include: { source: { select: { name: true } } } }),
    db.publicHoliday.findMany({ where: { hidden: true, date: { gte: toDb(now) } }, orderBy: { date: "asc" }, take: 200 }),
    db.holidaySource.findMany({ orderBy: { createdAt: "asc" } }),
  ])
  const personOptions = [{ value: "", label: `Default (${s.holidayState})` }, ...stateOptions]

  return (
    <Panel title="Public Holidays">
      <ActionForm action={saveHolidaySettings}>
        <label className="flex items-center gap-2.5 text-[13px] font-semibold">
          <input type="checkbox" name="holidaysOn" defaultChecked={s.holidaysOn} className="size-[18px] accent-primary" />
          Put public holidays on timesheets
        </label>
        <span className="-mt-1.5 text-xs text-muted-foreground">
          Each holiday fills in the person&apos;s day hours (the same as a leave day) as normal hours, counted toward overtime limits. Hours worked on a holiday are marked as worked on a public holiday.
        </span>
        <label className="flex max-w-xs flex-col gap-1.5 text-xs font-bold">
          Default state
          <Pick name="holidayState" defaultValue={s.holidayState} options={stateOptions} aria-label="Default state" />
          <span className="font-medium text-muted-foreground">For anyone without their own state below.</span>
        </label>
        <label className="flex items-center gap-2.5 text-[13px] font-semibold">
          <input type="checkbox" name="holidaysBuiltin" defaultChecked={s.holidaysBuiltin} className="size-[18px] accent-primary" />
          Fill the list from the built-in holiday calendar (every state, refreshed weekly)
        </label>
        <label className="flex items-center gap-2.5 text-[13px] font-semibold">
          <input type="checkbox" name="holidayWeekendShift" defaultChecked={s.holidayWeekendShift} className="size-[18px] accent-primary" />
          Move weekend holidays to the next business day
        </label>
        <span className="-mt-1.5 text-xs text-muted-foreground">
          A public holiday on a Saturday or Sunday puts its hours on the next weekday that isn&apos;t a holiday (Christmas on Saturday → Monday, Boxing Day on Sunday → Tuesday). Skipped when the list already has a substitute day for it, so it&apos;s never paid twice.
        </span>
        <details className="group rounded-xl bg-surface2 px-3.5 py-2.5">
          <summary className="cursor-pointer text-[13px] font-bold">Each person&apos;s state</summary>
          <ul className="mt-2 flex flex-col">
            {people.map((p) => (
              <li key={p.id} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span>
                <Pick name={`st_${p.id}`} defaultValue={p.state ?? ""} options={personOptions} aria-label={`${p.name}'s state`} className="w-44 flex-none" />
              </li>
            ))}
          </ul>
          <span className="text-xs text-muted-foreground">Only admins can change these. A change applies to timesheets not sent yet.</span>
        </details>
        <SubmitButton>Save</SubmitButton>
      </ActionForm>

      <div className="mt-5 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold">The next 12 months</span>
          <span className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{s.holidaySyncAt ? `Refreshed ${when(s.holidaySyncAt)}${s.holidaySyncNote ? ` · ${s.holidaySyncNote}` : ""}` : "Not refreshed yet"}</span>
            <ActionButton size="sm" variant="outline" run={refreshHolidaysNow}>
              Refresh Now
            </ActionButton>
          </span>
        </div>
        {upcoming.length ? (
          <ul className="flex flex-col">
            {upcoming.map((h) => (
              <li key={h.id} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                <span className="w-32 flex-none text-[13px] font-extrabold">{dayLong(fromDb(h.date))}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-bold">{h.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {statesLabel(h.states)}
                    {h.fullDay ? "" : " · part day (no hours)"} · {h.source?.name ?? ORIGIN[h.origin] ?? h.origin}
                  </span>
                </span>
                <RowMenu label={`${h.name} options`} items={[{ label: "Delete", icon: <Trash2 />, danger: true, confirm: `Delete ${h.name}? It comes off timesheets not sent yet.`, run: removeHoliday.bind(null, h.id) }]} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-surface2 px-3.5 py-3 text-sm text-muted-foreground">Nothing on the list yet. Turn on the built-in calendar, add a calendar link or add a day below.</p>
        )}
        {hidden.length ? (
          <details className="rounded-xl bg-surface2 px-3.5 py-2.5">
            <summary className="cursor-pointer text-[13px] font-bold">Deleted days ({hidden.length})</summary>
            <ul className="mt-2 flex flex-col">
              {hidden.map((h) => (
                <li key={h.id} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                  <span className="w-32 flex-none text-[13px] font-bold text-muted-foreground">{dayLong(fromDb(h.date))}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {h.name} · {statesLabel(h.states)}
                  </span>
                  <ActionButton size="sm" variant="outline" className="bg-surface" run={restoreHoliday.bind(null, h.id)}>
                    Restore
                  </ActionButton>
                </li>
              ))}
            </ul>
            <span className="text-xs text-muted-foreground">Deleted days stay deleted when the list refreshes.</span>
          </details>
        ) : null}
      </div>

      <details className="mt-4 rounded-xl bg-surface2 px-3.5 py-2.5">
        <summary className="cursor-pointer text-[13px] font-bold">Add a day by hand</summary>
        <ActionForm action={addHoliday} className="mt-3 flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[200px_1fr]">
            <label className="flex flex-col gap-1.5 text-xs font-bold">
              Date
              <DatePicker name="date" aria-label="Date" required />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold">
              Name
              <Input name="name" placeholder="e.g. Christmas Shutdown or a local show day" />
            </label>
          </div>
          <StateTicks prefix="new_" />
          <label className="flex items-center gap-2.5 text-[13px] font-semibold">
            <input type="checkbox" name="partDay" className="size-[18px] accent-primary" />
            Part of the day only (named on timesheets, no hours filled in)
          </label>
          <SubmitButton>Add Day</SubmitButton>
        </ActionForm>
      </details>

      <div className="mt-4 flex flex-col gap-2">
        <span className="text-xs font-bold">Calendar links</span>
        {sources.length ? (
          <ul className="flex flex-col">
            {sources.map((src) => (
              <li key={src.id} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-bold">{src.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {src.states.length ? statesLabel(src.states) : "States from each day's name"}
                    {src.syncAt ? ` · read ${when(src.syncAt)}` : ""}
                    {src.syncNote ? ` · ${src.syncNote}` : ""}
                  </span>
                </span>
                <RowMenu label={`${src.name} options`} items={[{ label: "Remove (and its days)", icon: <Unlink />, danger: true, confirm: `Remove ${src.name} and the days it added?`, run: removeSource.bind(null, src.id) }]} />
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-xs text-muted-foreground">
            Add any iCal link: a Google Calendar&apos;s “Secret address in iCal format” (Settings › the calendar › Integrate calendar), Outlook, or a council .ics.
          </span>
        )}
        <AddSource />
      </div>
    </Panel>
  )
}

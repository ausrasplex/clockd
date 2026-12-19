"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { requirePerm } from "@/lib/dal"
import { isDateStr, toDb } from "@/lib/hours"
import { titleCase } from "@/lib/names"
import { getSettings } from "@/lib/settings"
import { addIcsSource, applyToOpenSheets, fetchIcs, previewIcs, refreshHolidays, type PreviewRow } from "@/lib/holidays"
import { STATE_CODES, cleanStates, isState } from "@/lib/holidays-parse"
import type { AdminState } from "../actions"

// Settings › Public Holidays: the switch, the default state and each person's, the list, and iCal sources.
// Every change brings unsent timesheets up to date.

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim()
const statesFrom = (f: FormData, prefix: string) => (f.get(`${prefix}all`) === "on" ? [] : cleanStates(STATE_CODES.filter((c) => f.get(`${prefix}${c}`) === "on")))

async function after() {
  const n = await applyToOpenSheets()
  revalidatePath("/admin/settings")
  revalidatePath("/week")
  revalidatePath("/")
  return n
}
const updated = (n: number) => (n ? ` ${n} open timesheet${n === 1 ? "" : "s"} updated.` : "")

export async function saveHolidaySettings(_: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("settings")
  const state = str(f, "holidayState")
  if (!isState(state)) return { error: "Choose the default state." }
  const before = await getSettings()
  const builtin = f.get("holidaysBuiltin") === "on"
  await db.settings.update({ where: { id: 1 }, data: { holidaysOn: f.get("holidaysOn") === "on", holidayState: state, holidaysBuiltin: builtin, holidayWeekendShift: f.get("holidayWeekendShift") === "on" } })
  const people = await db.user.findMany({ select: { id: true, state: true } })
  for (const p of people) {
    if (!f.has(`st_${p.id}`)) continue
    const v = str(f, `st_${p.id}`)
    const next = isState(v) ? v : null
    if (next !== p.state) await db.user.update({ where: { id: p.id }, data: { state: next } })
  }
  // switching the built-in calendar on (or the first save): fill the list now
  if (builtin && (!before.holidaysBuiltin || !before.holidaySyncAt)) await refreshHolidays().catch(() => 0)
  const n = await after()
  return { ok: `Saved.${updated(n)}` }
}

export async function refreshHolidaysNow(): Promise<AdminState> {
  await requirePerm("settings")
  try {
    const added = await refreshHolidays()
    const n = await after()
    return { ok: `${added ? `${added} new day${added === 1 ? "" : "s"} added.` : "Up to date."}${updated(n)}` }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't refresh." }
  }
}

export async function addHoliday(_: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("settings")
  const date = str(f, "date")
  const name = titleCase(str(f, "name")).slice(0, 120)
  if (!isDateStr(date)) return { error: "Choose the date." }
  if (!name) return { error: "Give the day a name, like Christmas Shutdown." }
  const states = statesFrom(f, "new_")
  if (f.get("new_all") !== "on" && !states.length) return { error: "Tick the states it's for (or All states)." }
  const fullDay = f.get("partDay") !== "on"
  await db.publicHoliday.upsert({
    where: { date_name: { date: toDb(date), name } },
    create: { date: toDb(date), name, states, fullDay, origin: "manual" },
    update: { states, fullDay, hidden: false },
  })
  const n = await after()
  return { ok: `${name} added.${updated(n)}` }
}

/** Deletes a day from the list. Ones from the calendar or a source stay hidden, so a refresh doesn't bring them back. */
export async function removeHoliday(id: string): Promise<AdminState> {
  await requirePerm("settings")
  const h = await db.publicHoliday.findUnique({ where: { id } })
  if (!h) return { ok: "Already gone." }
  if (h.origin === "manual") await db.publicHoliday.delete({ where: { id } })
  else await db.publicHoliday.update({ where: { id }, data: { hidden: true } })
  const n = await after()
  return { ok: `${h.name} deleted.${updated(n)}` }
}

export async function restoreHoliday(id: string): Promise<AdminState> {
  await requirePerm("settings")
  const h = await db.publicHoliday.update({ where: { id }, data: { hidden: false } }).catch(() => null)
  if (!h) return { error: "That day isn't there any more." }
  const n = await after()
  return { ok: `${h.name} is back.${updated(n)}` }
}

export type SourcePreview = { rows?: PreviewRow[]; error?: string }

/** Reads an iCal link and returns what it would add, for the admin to tick. Nothing is saved yet. */
export async function previewSource(url: string, states: string[]): Promise<SourcePreview> {
  await requirePerm("settings")
  try {
    const rows = await previewIcs(await fetchIcs(url), cleanStates(states))
    if (!rows.length) return { error: "That calendar has no days from the past year on." }
    return { rows }
  } catch (e) {
    return { error: e instanceof Error ? (e.name === "TimeoutError" ? "The link took too long to answer." : e.message) : "Couldn't read that link." }
  }
}

export async function addSource(name: string, url: string, states: string[], keys: string[]): Promise<AdminState> {
  await requirePerm("settings")
  try {
    const res = await addIcsSource(titleCase(name.trim()).slice(0, 80), url, cleanStates(states), new Set(keys))
    const n = await after()
    return { ok: `${res.source.name} added: ${res.added} new day${res.added === 1 ? "" : "s"} on the list.${updated(n)}` }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't add that calendar." }
  }
}

/** Removes a source and the days it added (days added by hand stay). */
export async function removeSource(id: string): Promise<AdminState> {
  await requirePerm("settings")
  const src = await db.holidaySource.findUnique({ where: { id } })
  if (!src) return { ok: "Already gone." }
  await db.publicHoliday.deleteMany({ where: { sourceId: id, origin: "ical" } })
  await db.holidaySource.delete({ where: { id } })
  const n = await after()
  return { ok: `${src.name} removed, with its days.${updated(n)}` }
}

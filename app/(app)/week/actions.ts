"use server"

import { redirect } from "next/navigation"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/dal"
import { checkDay, jobOptions } from "@/lib/editor-data"
import { emailSheet } from "@/lib/send"
import { canWorkerEdit, isPlanned, loadSheet, logHistory, periodNoun, saveDay, sheetDates } from "@/lib/timesheets"
import { today } from "@/lib/hours"
import type { DayState } from "@/components/week/types"

/** Saves one day of the signed-in person's own timesheet (the editor calls this as they type). */
export async function saveDayAction(sheetId: string, day: DayState) {
  const me = await requireUser()
  const sheet = await loadSheet(sheetId)
  if (!sheet || sheet.userId !== me.id) return { error: "That timesheet isn't yours." }
  if (!canWorkerEdit(sheet)) return { error: "This timesheet has been sent, so it's locked." }
  const jobs = new Map((await jobOptions()).map((j) => [j.id, j.label]))
  const input = checkDay(day, sheet.mode, sheetDates(sheet), jobs)
  if ("error" in input) return { error: input.error }
  await saveDay(sheetId, input)
  return { ok: true as const }
}

/** Send: locks the timesheet and emails it to payroll. */
export async function sendSheetAction(sheetId: string) {
  const me = await requireUser()
  const sheet = await loadSheet(sheetId)
  if (!sheet || sheet.userId !== me.id) return { error: "That timesheet isn't yours." }
  if (!canWorkerEdit(sheet)) return { error: "This timesheet has already been sent." }
  if (!sheet.days.some((d) => d.entries.length)) return { error: "Add some hours before sending." }
  if (isPlanned(sheet, today())) return { error: `This ${periodNoun(sheet.periodDays).toLowerCase()} hasn't started yet. It can be sent once it starts.` }

  const again = sheet.status === "SENT_BACK"
  const locked = await db.timesheet.updateMany({
    where: { id: sheetId, status: { in: ["DRAFT", "SENT_BACK"] } },
    data: { status: "SENT", sentAt: new Date(), emailStatus: "PENDING", emailError: null, sendBackNote: null, amendedAt: null },
  })
  if (!locked.count) return { error: "This timesheet has already been sent." }
  await logHistory(sheetId, me.id, "sent", again ? `Sent again by ${me.name}` : `Sent by ${me.name}`)
  await emailSheet(sheetId, { kind: "sent" }, me.id)
  redirect(`/timesheets/${sheetId}?sent=1`)
}

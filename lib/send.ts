import "server-only"
import { linkSites } from "@/lib/sites"
import { db } from "@/lib/db"
import { addresses, appUrl, MailError, sendMail, type Attachment } from "@/lib/mail"
import { getSettings } from "@/lib/settings"
import { fileBase, renderEmail, type EmailKind } from "@/lib/email-html"
import { csvOf } from "@/lib/csv"
import { pdfOf } from "@/lib/pdf"
import { buildModel } from "@/lib/pdf/model"
import { subjectLine } from "@/lib/subject"
import { sendLook, templateText } from "@/lib/email-brand"
import { fillBody, fillLine } from "@/lib/email-templates"
import { loadSheet, logHistory, retotal, totalsOf } from "@/lib/timesheets"

// Emailing a timesheet to payroll: when it's sent, when an admin amends it, when it's sent back (please ignore),
// and when an admin resends one whose email failed. The email's result is kept on the timesheet.

export async function emailSheet(sheetId: string, kind: EmailKind, actorId: string | null) {
  await linkSites(sheetId)
  await retotal(sheetId)
  const sheet = await loadSheet(sheetId)
  if (!sheet) throw new Error("That timesheet doesn't exist.")
  const s = await getSettings()
  const t = await totalsOf(sheet)

  const to = addresses(s.sendTo)
  if (!to.length) {
    await failed(sheetId, actorId, "No Send-to address is set (Settings).")
    return { ok: false as const, error: "No Send-to address is set yet. An admin needs to add one in Settings." }
  }

  const base = fileBase(sheet)
  const attachments: Attachment[] = []
  const files: string[] = []
  if (s.attachPdf) {
    const banner =
      kind.kind === "amended"
        ? { tone: "amended" as const, text: `AMENDED BY ADMIN. ${kind.changes.join("; ")}${kind.reason ? `. Reason: ${kind.reason}` : ""}` }
        : kind.kind === "ignore"
          ? { tone: "ignore" as const, text: "PLEASE IGNORE: this timesheet was sent back for changes. A corrected one will follow." }
          : undefined
    attachments.push({ filename: `${base}.pdf`, content: await pdfOf(sheet, t, banner), contentType: "application/pdf" })
    files.push(`${base}.pdf`)
  }
  if (s.attachCsv && kind.kind !== "ignore") {
    attachments.push({ filename: `${base}.csv`, content: csvOf(sheet, t, s.otSplit), contentType: "text/csv" })
    files.push(`${base}.csv`)
  }

  const b = await sendLook(s)
  const tpl = templateText(s, "timesheet")
  const values = { ...b.values, ...buildModel(sheet, t, s).values }
  const subject = subjectLine(s.emailSubject, values)
  const mail = renderEmail(sheet, t, kind, {
    appUrl: appUrl(),
    files,
    split: s.otSplit,
    subject,
    look: b.look,
    message: fillBody(tpl.body ?? "", values),
    buttonLabel: fillLine(tpl.button ?? "", values),
    values,
  })
  const cc = [...addresses(s.cc), ...(s.copyWorker ? [sheet.user.email] : [])]
  try {
    await sendMail(s, { to, cc, replyTo: `${sheet.user.name} <${sheet.user.email}>`, subject: mail.subject, html: mail.html, text: mail.text, attachments })
  } catch (e) {
    const error = e instanceof MailError ? e.message : "The email couldn't be sent."
    await failed(sheetId, actorId, error)
    return { ok: false as const, error }
  }
  await db.timesheet.update({ where: { id: sheetId }, data: { emailStatus: "DELIVERED", emailError: null } })
  const what = kind.kind === "amended" ? "Amended copy emailed" : kind.kind === "ignore" ? "“Please ignore” emailed" : "Emailed"
  await logHistory(sheetId, actorId, "emailed", `${what} to ${to.join(", ")}`)
  return { ok: true as const }
}

async function failed(sheetId: string, actorId: string | null, error: string) {
  await db.timesheet.update({ where: { id: sheetId }, data: { emailStatus: "FAILED", emailError: error } })
  await logHistory(sheetId, actorId, "email_failed", `Email failed: ${error}`)
}

import "server-only"
import { appUrl, sendMail } from "@/lib/mail"
import { sendLook, templateText } from "@/lib/email-brand"
import { noticeEmail } from "@/lib/email-layout"
import type { TemplateKey } from "@/lib/email-templates"
import type { SettingsRow } from "@/lib/settings"

// Short emails to people (invites, password resets, "your timesheet was sent back / changed", leave, claims), each
// from its template (Settings › Email Templates) in the shared brand look.

/** Renders one of the short templates with these values. */
export async function renderNotice(s: SettingsRow, key: TemplateKey, values: Record<string, string>, o: { href?: string; footer?: string } = {}) {
  const b = await sendLook(s)
  return noticeEmail(b.look, templateText(s, key), { ...b.values, ...values }, o)
}

/** Renders and sends one of the short templates. Throws MailError when it can't be sent. */
export async function sendNotice(
  s: SettingsRow,
  key: TemplateKey,
  msg: { to: string | string[]; cc?: string | string[]; replyTo?: string },
  values: Record<string, string>,
  o: { href?: string; footer?: string } = {}
) {
  const m = await renderNotice(s, key, values, o)
  await sendMail(s, { ...msg, ...m })
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? ""

export async function sendInviteEmail(s: SettingsRow, to: string, token: string, role: "ADMIN" | "WORKER", from: string, name?: string | null) {
  await sendNotice(
    s,
    role === "ADMIN" ? "inviteAdmin" : "invite",
    { to },
    { inviter: from, email: to, name: name ?? "", firstName: name ? firstName(name) : "" },
    { href: `${appUrl()}/invite/${token}`, footer: "Not expecting this? You can ignore it." }
  )
}

export async function sendResetEmail(s: SettingsRow, user: { email: string; name: string }, token: string) {
  await sendNotice(s, "reset", { to: user.email }, { name: user.name, firstName: firstName(user.name) }, { href: `${appUrl()}/reset/${token}`, footer: "Didn't ask for this? Tell your admin." })
}

/** Tells a worker about their timesheet (changed or sent back). */
export async function tellWorker(s: SettingsRow, user: { email: string; name: string }, sheetId: string, key: "sheetChanged" | "sheetSentBack", values: Record<string, string>) {
  await sendNotice(s, key, { to: user.email }, { name: user.name, firstName: firstName(user.name), ...values }, { href: `${appUrl()}/timesheets/${sheetId}` })
}

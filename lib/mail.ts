import "server-only"
import nodemailer from "nodemailer"
import { open } from "@/lib/secret"
import { sendLook } from "@/lib/email-brand"
import type { SettingsRow } from "@/lib/settings"

// Sends email through the SMTP server set in Settings, from the brand's name, with its header logo attached inline.

export type Attachment = { filename: string; content: Buffer | string; contentType: string }

export class MailError extends Error {}

function transport(s: SettingsRow) {
  if (!s.smtpHost || !s.mailFrom) throw new MailError("Email isn't set up yet: an admin needs to fill in Settings.")
  const pass = open(s.smtpPassEnc)
  if (pass === null) throw new MailError("The saved SMTP password can't be read (the server's secret key changed). Enter it again in Settings.")
  return nodemailer.createTransport({
    host: s.smtpHost,
    port: s.smtpPort,
    secure: s.smtpSecure,
    auth: s.smtpUser ? { user: s.smtpUser, pass } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  })
}

export async function sendMail(
  s: SettingsRow,
  msg: { to: string | string[]; cc?: string | string[]; replyTo?: string; subject: string; html: string; text: string; attachments?: Attachment[] }
) {
  const t = transport(s)
  const brand = await sendLook(s)
  try {
    const info = await t.sendMail({
      from: { name: brand.fromName, address: s.mailFrom },
      to: msg.to,
      cc: msg.cc,
      replyTo: msg.replyTo,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      attachments: [
        ...(brand.inline ? [brand.inline] : []),
        ...(msg.attachments ?? []),
      ],
    })
    return info.messageId as string
  } catch (e) {
    throw new MailError(e instanceof Error ? e.message : String(e))
  }
}

/** Splits "a@x.com, b@y.com" into addresses, dropping blanks. */
export const addresses = (v: string) =>
  v
    .split(/[,;\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

/** The address Clock'd is opened on, for links in emails. */
export const appUrl = () => (process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "")

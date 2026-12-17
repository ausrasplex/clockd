"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { requirePerm } from "@/lib/dal"
import { getSettings } from "@/lib/settings"
import { MailError, sendMail } from "@/lib/mail"
import { sendLook } from "@/lib/email-brand"
import { previewEmail, renderSample } from "@/lib/email-preview"
import { brandOf, templateDef, templatesOf, TEMPLATES, type EmailBrand, type TemplateField, type TemplateKey, type TemplateText } from "@/lib/email-templates"
import type { AdminState } from "../actions"

const done = () => {
  revalidatePath("/admin/emails")
  revalidatePath("/admin/settings")
}
const isKey = (k: string): k is TemplateKey => TEMPLATES.some((t) => t.key === k)
const LIMIT: Record<TemplateField, number> = { subject: 200, heading: 200, body: 4000, button: 60 }

/** Keeps only this template's fields, trimmed to size. */
function clean(key: TemplateKey, text: TemplateText) {
  const def = templateDef(key)
  const out: TemplateText = {}
  for (const f of Object.keys(def.defaults) as TemplateField[]) {
    const v = text[f]
    if (typeof v !== "string") continue
    out[f] = f === "body" ? v.replace(/\r\n?/g, "\n").slice(0, LIMIT.body) : v.replace(/\s+/g, " ").trim().slice(0, LIMIT[f])
  }
  return out
}

export async function saveEmailBrand(brand: EmailBrand): Promise<AdminState> {
  await requirePerm("emails")
  await db.settings.update({ where: { id: 1 }, data: { emailBrand: brandOf(brand) } })
  done()
  return { ok: "Saved. Every email uses this look now." }
}

/** Saves one template. Fields that match the built-in aren't stored, so they pick up future improvements. */
export async function saveEmailTemplate(key: string, text: TemplateText): Promise<AdminState> {
  await requirePerm("emails")
  if (!isKey(key)) return { error: "That email doesn't exist." }
  const def = templateDef(key)
  const t = clean(key, text)
  const s = await getSettings()
  const all = templatesOf(s.emailTemplates)
  const mine: TemplateText = {}
  for (const [f, v] of Object.entries(t) as [TemplateField, string][]) {
    if (key === "timesheet" && f === "subject") continue // stored in its own column below
    if (v !== def.defaults[f] && (v.trim() || f === "body")) mine[f] = v
  }
  if (Object.keys(mine).length) all[key] = mine
  else delete all[key]
  await db.settings.update({
    where: { id: 1 },
    data: {
      emailTemplates: all,
      ...(key === "timesheet" ? { emailSubject: t.subject && t.subject !== def.defaults.subject ? t.subject : "" } : {}),
    },
  })
  done()
  return { ok: `${def.title} saved.` }
}

export async function resetEmailTemplate(key: string): Promise<AdminState> {
  await requirePerm("emails")
  if (!isKey(key)) return { error: "That email doesn't exist." }
  const s = await getSettings()
  const all = templatesOf(s.emailTemplates)
  delete all[key]
  await db.settings.update({ where: { id: 1 }, data: { emailTemplates: all, ...(key === "timesheet" ? { emailSubject: "" } : {}) } })
  done()
  return { ok: `${templateDef(key).title} is back to the built-in text.` }
}

/** The live preview: the template as typed, in the brand as set on the page (saved or not). */
export async function previewTemplate(key: string, text: TemplateText, brand: EmailBrand) {
  await requirePerm("emails")
  if (!isKey(key)) return { subject: "", html: "" }
  return previewEmail(await getSettings(), key, clean(key, text), brand)
}

/** Sends the template as typed, with sample details, to the admin. Uses the saved brand (it's what will go out). */
export async function sendTemplateTest(key: string, text: TemplateText): Promise<AdminState> {
  const me = await requirePerm("emails")
  if (!isKey(key)) return { error: "That email doesn't exist." }
  const s = await getSettings()
  const m = renderSample(s, key, clean(key, text), await sendLook(s))
  try {
    await sendMail(s, { to: me.email, subject: `[TEST] ${m.subject}`, html: m.html, text: m.text })
  } catch (e) {
    return { error: e instanceof MailError ? e.message : "The email couldn't be sent." }
  }
  return { ok: `Test sent to ${me.email}.` }
}

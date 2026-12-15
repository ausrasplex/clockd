// Email templates: every email Clock'd sends, with text admins can change (Settings › Email Templates) and the
// branding they all share. No server imports, so the editor can preview as you type.
//
// Text rules, kept simple enough to explain in one line on the page:
// - {placeholders} are filled in; an unknown {word} is left as typed so typos are easy to spot.
// - A blank line starts a new paragraph; a single line break stays a line break.
// - A paragraph whose placeholder comes out empty is left out (so "Reason: {reason}" vanishes when there's no reason).

export type BrandLook = "clockd" | "company"
export type HeaderStyle = "both" | "logo" | "name"
export type TileStyle = "soft" | "tint"
export type Corners = "round" | "soft" | "square"
export type ButtonShape = "pill" | "rounded" | "square"
export type ButtonFill = "solid" | "outline"
export type FontKey = "jakarta" | "system" | "arial" | "verdana" | "trebuchet" | "georgia"
export type Align = "left" | "center"

/** Fonts that hold up in mail apps: each falls back to something every phone and PC has. */
export const FONTS: Record<FontKey, { label: string; stack: string }> = {
  jakarta: { label: "Plus Jakarta Sans", stack: "'Plus Jakarta Sans', 'Segoe UI', Helvetica, Arial, sans-serif" },
  system: { label: "Phone and PC default", stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" },
  arial: { label: "Arial / Helvetica", stack: "Arial, Helvetica, sans-serif" },
  verdana: { label: "Verdana", stack: "Verdana, Geneva, sans-serif" },
  trebuchet: { label: "Trebuchet", stack: "'Trebuchet MS', 'Lucida Grande', sans-serif" },
  georgia: { label: "Georgia (serif)", stack: "Georgia, 'Times New Roman', serif" },
}

/** What's saved (Settings.emailBrand). Blank strings mean "use the default". */
export type EmailBrand = {
  look: BrandLook // Clock'd's own icon and colours, or the company details from PDF Layouts
  name: string // the name in the header and {app}; blank: Clock'd, or the company name
  fromName: string // the sender name people see in their inbox; blank: the name above
  header: HeaderStyle
  accent: string // #rrggbb for the header band and buttons; blank: Clock'd's ink, or the company colour
  tiles: TileStyle // the three number tiles on timesheet and claim emails: Clock'd's pastels, or tints of the accent
  footer: string // a line under every email (address, ABN, phone); may use {company} and {app}
  corners: Corners // the cards, band and tiles
  button: ButtonShape
  buttonFill: ButtonFill
  background: string // #rrggbb behind the cards; blank: Soft grey
  font: FontKey
  alignHeader: Align // the logo and name at the top
  alignHeading: Align // headings, and the band on timesheet and claim emails
  alignContent: Align // the message
  alignButton: Align | "auto" // auto: as each email has it (centred on timesheets, left elsewhere)
}

export const DEFAULT_BRAND: EmailBrand = {
  look: "clockd",
  name: "",
  fromName: "",
  header: "both",
  accent: "",
  tiles: "soft",
  footer: "",
  corners: "round",
  button: "pill",
  buttonFill: "solid",
  background: "",
  font: "jakarta",
  alignHeader: "left",
  alignHeading: "left",
  alignContent: "left",
  alignButton: "auto",
}

const HEX = /^#[0-9a-fA-F]{6}$/

/** A saved brand, with anything missing or broken put back to the default. */
export function brandOf(saved: unknown): EmailBrand {
  const v = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>
  const s = (k: string, max: number) => (typeof v[k] === "string" ? (v[k] as string).slice(0, max) : "")
  const one = <T extends string>(k: string, ok: readonly T[], d: T): T => (ok.includes(v[k] as T) ? (v[k] as T) : d)
  const al = (k: string) => one<Align>(k, ["left", "center"], "left")
  return {
    look: v.look === "company" ? "company" : "clockd",
    name: s("name", 60).trim(),
    fromName: s("fromName", 60).trim(),
    header: v.header === "logo" || v.header === "name" ? v.header : "both",
    accent: HEX.test(s("accent", 7)) ? s("accent", 7).toLowerCase() : "",
    tiles: v.tiles === "tint" ? "tint" : "soft",
    footer: s("footer", 300).trim(),
    corners: one<Corners>("corners", ["round", "soft", "square"], "round"),
    button: one<ButtonShape>("button", ["pill", "rounded", "square"], "pill"),
    buttonFill: one<ButtonFill>("buttonFill", ["solid", "outline"], "solid"),
    background: HEX.test(s("background", 7)) ? s("background", 7).toLowerCase() : "",
    font: one<FontKey>("font", Object.keys(FONTS) as FontKey[], "jakarta"),
    alignHeader: al("alignHeader"),
    alignHeading: al("alignHeading"),
    alignContent: al("alignContent"),
    alignButton: one<Align | "auto">("alignButton", ["left", "center", "auto"], "auto"),
  }
}

export type TemplateKey =
  | "timesheet"
  | "claim"
  | "invite"
  | "inviteAdmin"
  | "reset"
  | "sheetChanged"
  | "sheetSentBack"
  | "leaveRequest"
  | "leaveApproved"
  | "leaveDeclined"
  | "claimBack"
  | "claimPaid"
  | "workwearRequest"
  | "workwearOrdered"
  | "workwearGiven"
  | "workwearDeclined"
  | "test"

export type TemplateField = "subject" | "heading" | "body" | "button"
export type TemplateText = Partial<Record<TemplateField, string>>

export type TemplateDef = {
  key: TemplateKey
  group: "To payroll and accounts" | "To people" | "To admins"
  title: string
  when: string
  /** The fields this email has, with their built-in text. */
  defaults: TemplateText
  /** Placeholders this email can use (on top of {app} and {company}), with example values for the preview. */
  sample: Record<string, string>
}

const PERSON = { name: "Sam Taylor", firstName: "Sam" }

export const TEMPLATES: TemplateDef[] = [
  {
    key: "timesheet",
    group: "To payroll and accounts",
    title: "Timesheet",
    when: "A timesheet is sent to payroll (also amended and please-ignore copies).",
    defaults: { subject: "Timesheet · {name} · {ending} · {total}", body: "", button: "Open in {app}" },
    sample: {}, // filled from the PDF placeholders by the page
  },
  {
    key: "claim",
    group: "To payroll and accounts",
    title: "Expense claim",
    when: "A claim is sent to accounts.",
    defaults: { subject: "Expense claim · {name} · {receipts} · {owed} to reimburse", body: "", button: "Open Claim Files" },
    sample: { ...PERSON, receipts: "3 receipts", count: "3", owed: "$142.50", total: "$198.00", gst: "$18.00", ref: "CL-7F3A2B", span: "2 Dec – 9 Dec" },
  },
  {
    key: "invite",
    group: "To people",
    title: "Invite",
    when: "An admin invites a worker.",
    defaults: {
      subject: "You're invited to {app}",
      heading: "You're invited to {app}",
      body: "{inviter} has invited you to {app}.\n\nYou'll log your hours each week and press Send; your timesheet goes straight to payroll.\n\nThe link works once and expires in 7 days.",
      button: "Set Your Password",
    },
    sample: { inviter: "Alex Morgan", email: "sam@example.com" },
  },
  {
    key: "inviteAdmin",
    group: "To people",
    title: "Invite (admin)",
    when: "An admin invites another admin.",
    defaults: {
      subject: "You're invited to {app}",
      heading: "You're invited to {app}",
      body: "{inviter} has invited you to {app} as an admin.\n\nYou'll see everyone's timesheets and manage people and settings.\n\nThe link works once and expires in 7 days.",
      button: "Set Your Password",
    },
    sample: { inviter: "Alex Morgan", email: "jo@example.com" },
  },
  {
    key: "reset",
    group: "To people",
    title: "Password reset",
    when: "An admin sends someone a reset link.",
    defaults: {
      subject: "Your {app} password",
      heading: "Set a new password",
      body: "Hi {firstName},\n\nAn admin made you a link to choose a new {app} password. It works once and expires in 24 hours.",
      button: "Choose a New Password",
    },
    sample: { ...PERSON },
  },
  {
    key: "sheetChanged",
    group: "To people",
    title: "Timesheet changed",
    when: "An admin changes someone's timesheet and ticks Tell them.",
    defaults: {
      subject: "Your timesheet for {range} was changed",
      heading: "Your timesheet for {range} was changed",
      body: "{admin} changed your timesheet.\n\nWhat changed: {changes}.\n\nReason: {reason}",
      button: "Open in {app}",
    },
    sample: { ...PERSON, admin: "Alex Morgan", range: "30 Nov – 6 Dec", changes: "Tue finish 3:30 pm → 4:00 pm", reason: "Site sign-out sheet" },
  },
  {
    key: "sheetSentBack",
    group: "To people",
    title: "Timesheet sent back",
    when: "An admin sends a timesheet back for a fix.",
    defaults: {
      subject: "Your timesheet for {range} needs a fix",
      heading: "Your timesheet for {range} needs a fix",
      body: "{admin} sent it back to you.\n\nWhat needs fixing: {note}\n\nIt's unlocked again. Change it and press Send.",
      button: "Open in {app}",
    },
    sample: { ...PERSON, admin: "Alex Morgan", range: "30 Nov – 6 Dec", note: "Thursday's job should be Northside Fit-out" },
  },
  {
    key: "leaveApproved",
    group: "To people",
    title: "Leave approved",
    when: "An admin approves a leave request.",
    defaults: {
      subject: "Your {type} for {days} was approved",
      heading: "Leave approved",
      body: "Hi {firstName},\n\nYour {type} for {days} was approved by {admin}.\n\n“{note}”\n\nIt's on your timesheet. In that week, press Confirm if you're still taking it.",
      button: "Open Leave",
    },
    sample: { ...PERSON, type: "annual leave", days: "Mon 14 Dec – Wed 16 Dec", hours: "22.8", count: "3", admin: "Alex Morgan", note: "Enjoy!" },
  },
  {
    key: "leaveDeclined",
    group: "To people",
    title: "Leave declined",
    when: "An admin declines a leave request.",
    defaults: {
      subject: "Your {type} for {days} was declined",
      heading: "Leave declined",
      body: "Hi {firstName},\n\nYour {type} for {days} was declined by {admin}.\n\n“{note}”",
      button: "Open Leave",
    },
    sample: { ...PERSON, type: "annual leave", days: "Mon 14 Dec – Wed 16 Dec", hours: "22.8", count: "3", admin: "Alex Morgan", note: "We're short that week, can we move it?" },
  },
  {
    key: "claimBack",
    group: "To people",
    title: "Claim sent back",
    when: "An admin sends an expense claim back.",
    defaults: {
      subject: "Your expense claim {ref} needs a change",
      heading: "Your claim needs a change",
      body: "Hi {firstName},\n\nYour claim {ref} was sent back.\n\n“{reason}”\n\nFix it in Receipts, then send it again.",
      button: "Open Receipts",
    },
    sample: { ...PERSON, ref: "CL-7F3A2B", reason: "The Bunnings receipt is cut off" },
  },
  {
    key: "claimPaid",
    group: "To people",
    title: "Claim paid",
    when: "An admin marks an expense claim paid.",
    defaults: {
      subject: "Your expense claim {ref} has been paid",
      heading: "Your claim has been paid",
      body: "Hi {firstName},\n\nYour claim for {amount} was paid on {paidOn}.\n\nReference: {paidRef}",
      button: "Open Receipts",
    },
    sample: { ...PERSON, ref: "CL-7F3A2B", amount: "$142.50", paidOn: "Fri 11 Dec 2026", paidRef: "EFT 88213" },
  },
  {
    key: "workwearOrdered",
    group: "To people",
    title: "Workwear ordered",
    when: "An admin marks a workwear request ordered.",
    defaults: {
      subject: "Ordered: {request}",
      heading: "Workwear ordered",
      body: "Hi {firstName},\n\n{admin} has ordered your {request}.\n\n“{note}”\n\nYou'll get another email when it's handed over.",
      button: "Open Workwear",
    },
    sample: { ...PERSON, request: "2 × Hi-Vis Polo, Short Sleeve · L", item: "Hi-Vis Polo, Short Sleeve", size: "L", qty: "2", admin: "Alex Morgan", note: "Should be here next week" },
  },
  {
    key: "workwearGiven",
    group: "To people",
    title: "Workwear handed over",
    when: "An admin marks a workwear request handed over.",
    defaults: {
      subject: "Handed over: {request}",
      heading: "Workwear handed over",
      body: "Hi {firstName},\n\n{admin} marked your {request} as handed over.\n\n“{note}”\n\nNot got it yet? Let an admin know.",
      button: "Open Workwear",
    },
    sample: { ...PERSON, request: "2 × Hi-Vis Polo, Short Sleeve · L", item: "Hi-Vis Polo, Short Sleeve", size: "L", qty: "2", admin: "Alex Morgan", note: "Left in the site office" },
  },
  {
    key: "workwearDeclined",
    group: "To people",
    title: "Workwear declined",
    when: "An admin declines a workwear request.",
    defaults: {
      subject: "Declined: {request}",
      heading: "Workwear request declined",
      body: "Hi {firstName},\n\nYour request for {request} was declined by {admin}.\n\n“{note}”",
      button: "Open Workwear",
    },
    sample: { ...PERSON, request: "2 × Hi-Vis Polo, Short Sleeve · L", item: "Hi-Vis Polo, Short Sleeve", size: "L", qty: "2", admin: "Alex Morgan", note: "You got two in October; talk to me" },
  },
  {
    key: "workwearRequest",
    group: "To admins",
    title: "Workwear request",
    when: "Someone requests workwear (every admin gets it).",
    defaults: {
      subject: "Workwear request · {name} · {request}",
      heading: "{name} asked for workwear",
      body: "{name} asked for {request}.\n\n“{note}”\n\nTheir saved sizes: {sizes}",
      button: "Open All Workwear",
    },
    sample: { ...PERSON, request: "2 × Hi-Vis Polo, Short Sleeve · L", item: "Hi-Vis Polo, Short Sleeve", size: "L", qty: "2", note: "Old ones faded", sizes: "Shirt L · Pants waist 87 cm, Long · Boot 10 AU/UK" },
  },
  {
    key: "leaveRequest",
    group: "To admins",
    title: "Leave request",
    when: "Someone asks for leave that needs approving (every admin gets it).",
    defaults: {
      subject: "Leave request · {name} · {Type} · {days}",
      heading: "{name} asked for leave",
      body: "{name} asked for {type}: {days} ({hours}h over {count} days).\n\n“{note}”",
      button: "Approve or Decline",
    },
    sample: { ...PERSON, type: "annual leave", Type: "Annual leave", days: "Mon 14 Dec – Wed 16 Dec", hours: "22.8", count: "3", note: "Family wedding up north" },
  },
  {
    key: "test",
    group: "To admins",
    title: "Test email",
    when: "Send Test to Me in Settings.",
    defaults: {
      subject: "{app} test email",
      heading: "{app} can send email",
      body: "This is a test from Settings. Timesheets will be sent the same way.",
    },
    sample: {},
  },
]

export const templateDef = (key: TemplateKey) => TEMPLATES.find((t) => t.key === key)!

export const FIELD_LABEL: Record<TemplateField, string> = { subject: "Subject", heading: "Heading", body: "Message", button: "Button" }

/** Saved edits for every template, keeping only known keys and fields. */
export function templatesOf(saved: unknown): Partial<Record<TemplateKey, TemplateText>> {
  const v = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>
  const out: Partial<Record<TemplateKey, TemplateText>> = {}
  for (const def of TEMPLATES) {
    const t = v[def.key]
    if (!t || typeof t !== "object") continue
    const text: TemplateText = {}
    for (const f of Object.keys(def.defaults) as TemplateField[]) {
      const x = (t as Record<string, unknown>)[f]
      if (typeof x === "string") text[f] = x
    }
    if (Object.keys(text).length) out[def.key] = text
  }
  return out
}

/** One template's text: what was saved, else the built-in. A field saved blank goes back to the built-in, except the optional payroll message. */
export function textOf(key: TemplateKey, saved: Partial<Record<TemplateKey, TemplateText>>): TemplateText {
  const def = templateDef(key)
  const mine = saved[key] ?? {}
  const out: TemplateText = {}
  for (const f of Object.keys(def.defaults) as TemplateField[]) {
    const v = mine[f]
    out[f] = v != null && (v.trim() || (f === "body" && def.defaults.body === "")) ? v : def.defaults[f]
  }
  return out
}

const fillOne = (t: string, values: Record<string, string>) => {
  let emptied = false
  const s = t.replace(/\{(\w+)\}/g, (m, k: string) => {
    if (!(k in values)) return m
    if (!values[k]) emptied = true
    return values[k]
  })
  return { s, emptied }
}

/** A one-line field (subject, heading, button): placeholders filled, spaces tidied. */
export function fillLine(t: string, values: Record<string, string>) {
  return fillOne(t, values).s.replace(/\s+/g, " ").replace(/\s+([.,:;])/g, "$1").trim()
}

/** The message: paragraphs of lines, filled in. Paragraphs with an empty placeholder are dropped. */
export function fillBody(t: string, values: Record<string, string>): string[][] {
  return t
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => fillOne(p.trim(), values))
    .filter((p) => p.s.trim() && !p.emptied)
    .map((p) => p.s.split("\n").map((l) => l.trim()))
}

/** {words} that this template doesn't know, to warn about typos. */
export function unknownIn(text: TemplateText, known: string[]) {
  const all = Object.values(text).join(" ")
  return [...new Set([...all.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].filter((k) => !known.includes(k))
}

/** Placeholders every email has. */
export const COMMON_PLACEHOLDERS = ["app", "company"]

import "server-only"
import { dateShort, dayShort, hoursLabel, periodWord, showBreak, showHours, showTime } from "@/lib/hours"
import { addonLabel, addonsOf, daysWorked, endOf, periodNoun, rowsOf, weeksOf, type Sheet, leaveOf, paidOf, unpaidOf } from "@/lib/timesheets"
import type { WeekResult } from "@/lib/hours"
import { button, buttonRow, ta, MSG, esc, paragraphsHtml, paragraphsText, shell, SOFT, type Look } from "@/lib/email-layout"

// The timesheet email, as in the mockup: table layout and inline styles only, so it looks the same in every
// mail app. The band, buttons, tiles, header and footer follow the email brand (lib/email-layout.ts); the optional
// message and the button's words come from the Timesheet template. The header logo is attached inline by lib/mail.ts.

export type EmailKind =
  | { kind: "sent" }
  | { kind: "amended"; changes: string[]; reason: string; previousSentAt: Date | null }
  | { kind: "ignore"; note: string; previousSentAt: Date | null }

const C = { ...SOFT, peach: SOFT.a2 }

export function when(d: Date) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: process.env.TZ || "Australia/Melbourne",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(d)
}

/** The subject: the one from Settings (filled in by the sender), or the default. Amended and please-ignore tags are always added. */
export function subjectOf(sheet: Sheet, t: WeekResult, k: EmailKind, custom?: string) {
  const pre = k.kind === "amended" ? "[AMENDED] " : k.kind === "ignore" ? "[PLEASE IGNORE] " : ""
  if (custom) return pre + custom
  return `${pre}Timesheet · ${sheet.user.name} · ${sheet.periodDays === 14 ? "fortnight" : "w/e"} ${sheet.periodDays === 14 ? "ending " : ""}${dateShort(endOf(sheet), true)} · ${hoursLabel(paidOf(sheet, t))}`
}

export function fileBase(sheet: Sheet) {
  const name = sheet.user.name.trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "timesheet"
  return `${name}-${endOf(sheet)}`
}

export type EmailOpts = {
  appUrl: string
  files: string[]
  split?: boolean
  subject?: string
  look: Look
  message?: string[][] // the template's optional message, filled in
  buttonLabel?: string
  values: Record<string, string> // for the brand footer
}

export function renderEmail(sheet: Sheet, t: WeekResult, k: EmailKind, opts: EmailOpts) {
  const L = opts.look
  const end = endOf(sheet)
  const word = periodWord(sheet.periodDays)
  const totals = sheet.mode === "TOTALS"
  const dim = k.kind === "ignore" ? "opacity:0.55;" : ""
  const rows = rowsOf(sheet)
  const unpaidMin = unpaidOf(sheet)
  const leaveMin = leaveOf(sheet) - unpaidMin // paid leave
  const holidayMin = rows.filter((r) => r.holiday).reduce((a, r) => a + r.hoursMin, 0)
  const addons = addonsOf(sheet)
  const otByDay = new Map(t.days.map((d) => [d.date, d.otMin]))
  const otLine = opts.split
    ? `1.5× ${showHours(t.ot15Min)} · 2× ${showHours(t.ot2Min)}`
    : totals
    ? "As entered"
    : t.days
        .filter((d) => d.otMin)
        .map((d) => `${dayShort(d.date).split(" ")[0]} ${showHours(d.otMin)}`)
        .join(" · ") || `None this ${word}`

  const banner =
    k.kind === "amended"
      ? box(C.peach, C.ink, "AMENDED BY ADMIN", [
          `This replaces the timesheet sent ${k.previousSentAt ? when(k.previousSentAt) : "earlier"}.`,
          k.changes.length ? `Changed: ${k.changes.join("; ")}.` : "",
          k.reason ? `Reason: “${k.reason}”` : "",
        ], L.radius.tile)
      : k.kind === "ignore"
        ? box(C.red, C.redInk, "PLEASE IGNORE THIS TIMESHEET", [
            `It was sent back to ${sheet.user.name} for changes. A corrected one will follow; don't pay from the version sent ${k.previousSentAt ? when(k.previousSentAt) : "earlier"}.`,
            k.note ? `What needs fixing: “${k.note}”` : "",
          ], L.radius.tile)
        : ""

  const tile = (bg: string, label: string, value: string, sub = "") =>
    `<td width="33%" style="padding:0 4px;"><div style="background:${bg};border-radius:${L.radius.tile}px;padding:12px 14px;color:${C.ink};">
      <div style="font-size:12px;font-weight:700;">${label}</div>
      <div style="font-size:24px;font-weight:800;line-height:1.2;">${value}</div>
      ${sub ? `<div style="font-size:11px;font-weight:600;">${esc(sub)}</div>` : ""}</div></td>`

  const th = (label: string, align = "left", width = "") =>
    `<th align="${align}" style="padding:12px 8px 8px 0;font-size:12px;font-weight:700;color:${C.muted};${width ? `width:${width};` : ""}">${label}</th>`

  const rowsHtml = (rs: typeof rows) => {
    let lastDate = ""
    return rs.map((r) => {
      const newDay = r.date !== lastDate
      lastDate = r.date
      const border = newDay ? `border-top:1px solid ${C.line};` : ""
      const a = r.leave ? (r.unpaid ? "Unpaid" : "Leave") : r.holiday && !totals ? "Holiday" : totals ? showHours(r.normalMin ?? 0) : `${showTime(r.start)} – ${showTime(r.finish)}`
      const b = r.leave || r.holiday ? "" : totals ? (r.otMin ? showHours(r.otMin) : "–") : r.breakMin != null ? (r.breakMin ? `${r.breakMin}m` : "–") : ""
      const dayOt = otByDay.get(r.date) ?? 0
      const note = [r.note, !totals && isLastOfDay(rs, r) && dayOt ? `${showHours(dayOt)}h overtime` : ""].filter(Boolean).join(" · ")
      return `<tr>
        <td valign="top" style="${border}padding:9px 8px 9px 0;font-weight:800;white-space:nowrap;">${newDay ? dayShort(r.date) : ""}</td>
        <td valign="top" style="${border}padding:9px 8px;"><div style="font-weight:700;">${esc(r.job)}${r.leave ? ` <span style="font-size:11px;font-weight:700;background:${C.a1};border-radius:999px;padding:1px 7px;">${r.unpaid ? "UNPAID · NOT IN TOTAL" : "LEAVE"}</span>` : ""}${r.holiday ? ` <span style="font-size:11px;font-weight:700;background:${C.peach};border-radius:999px;padding:1px 7px;">HOLIDAY</span>` : ""}</div>${note ? `<div style="font-size:12px;color:${C.muted};">${esc(note)}</div>` : ""}</td>
        <td valign="top" style="${border}padding:9px 8px;white-space:nowrap;">${a}</td>
        <td valign="top" style="${border}padding:9px 8px;color:${C.muted};white-space:nowrap;">${b}</td>
        <td valign="top" align="right" style="${border}padding:9px 0 9px 8px;font-weight:800;">${showHours(r.hoursMin)}</td>
      </tr>`
    }).join("")
  }
  const weeks = weeksOf(sheet, t)
  const split = weeks.length > 1
  const body = weeks
    .map(
      (w) =>
        (split
          ? `<tr><td colspan="4" style="border-top:2px solid ${C.line};padding:14px 8px 4px 0;font-size:12px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:${C.muted};">${esc(w.label)}</td><td align="right" style="border-top:2px solid ${C.line};padding:14px 0 4px 8px;font-size:12px;font-weight:800;color:${C.muted};">${hoursLabel(w.totalMin)}</td></tr>`
          : "") + (w.rows.length ? rowsHtml(w.rows) : split ? `<tr><td colspan="5" style="padding:6px 0;color:${C.muted};">No hours</td></tr>` : "")
    )
    .join("")

  const addonText = addons.length ? addons.map((a) => `${addonLabel(a.addon)} · ${dateShort(a.date)} (${dayShort(a.date).split(" ")[0]})`).join("<br>") : `None this ${word}`

  const subject = subjectOf(sheet, t, k, opts.subject)
  const message = opts.message ?? []
  const pageRows = `${banner ? `<tr><td style="padding:0 0 18px;">${banner}</td></tr>` : ""}
  ${message.length ? `<tr><td style="padding:0 0 18px;${dim}"><div style="background:${C.card};border-radius:${L.radius.card}px;padding:18px 20px 10px;">${paragraphsHtml(message, MSG + ta(L.align.content))}</div></td></tr>` : ""}
  <tr><td style="padding:0 0 18px;${dim}"><div style="background:${L.accent};border-radius:${L.radius.card}px;padding:22px;color:${L.onAccent};">
    <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${L.eyebrow};${ta(L.align.heading)}">Timesheet · ${word} ending ${dayShort(end).split(" ")[0]} ${dateShort(end, true)}</div>
    <div style="font-size:26px;font-weight:800;letter-spacing:-0.02em;padding:4px 0;${ta(L.align.heading)}">${esc(sheet.user.name)}</div>
    <div style="font-size:13px;color:${L.accentMuted};padding-bottom:16px;${ta(L.align.heading)}">Sent ${sheet.sentAt ? when(sheet.sentAt) : when(new Date())}${sheet.amendedAt ? ` · amended ${when(sheet.amendedAt)}` : ""}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 -4px;"><tr>
      ${tile(L.tiles[0], "Total hours", hoursLabel(paidOf(sheet, t)), [holidayMin || leaveMin ? `Incl. ${[holidayMin ? `${showHours(holidayMin)}h public holiday` : "", leaveMin ? `${showHours(leaveMin)}h leave` : ""].filter(Boolean).join(" · ")}` : "", unpaidMin ? `Excl. ${showHours(unpaidMin)}h unpaid leave` : ""].filter(Boolean).join(" · "))}
      ${tile(L.tiles[1], "Days worked", String(daysWorked(sheet)))}
      ${tile(L.tiles[2], "Overtime", hoursLabel(t.otMin), otLine)}
    </tr></table></div></td></tr>
  <tr><td style="padding:0 0 18px;${dim}"><div style="background:${C.card};border-radius:${L.radius.card}px;padding:8px 20px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;color:${C.ink};border-collapse:collapse;">
      <tr>${th("Day", "left", "64px")}${th("Job / site")}${th(totals ? "Normal" : "Time", "left", "104px")}${th(totals ? "Overtime" : "Break", "left", "60px")}${th("Hours", "right", "52px")}</tr>
      ${body || `<tr><td colspan="5" style="border-top:1px solid ${C.line};padding:12px 0;color:${C.muted};">No hours this ${word}</td></tr>`}
      <tr><td colspan="4" style="border-top:2px solid ${C.ink};padding:12px 8px 4px 0;font-weight:800;">${periodNoun(sheet.periodDays)} total${t.otMin ? ` <span style="font-weight:600;color:${C.muted};">incl. ${showHours(t.otMin)}h overtime</span>` : ""}</td>
        <td align="right" style="border-top:2px solid ${C.ink};padding:12px 0 4px 8px;font-size:16px;font-weight:800;">${hoursLabel(paidOf(sheet, t))}</td></tr>
    </table></div></td></tr>
  <tr><td style="padding:0 0 18px;${dim}"><div style="background:${C.card};border-radius:${L.radius.card}px;padding:18px 20px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;color:${C.ink};"><tr>
      <td valign="top" width="50%"><div style="font-size:12px;font-weight:700;color:${C.muted};padding-bottom:4px;">Add-ons</div><div style="font-weight:700;">${addonText}</div></td>
      <td valign="top" width="50%"><div style="font-size:12px;font-weight:700;color:${C.muted};padding-bottom:4px;">Attached</div><div style="font-weight:700;">${opts.files.length ? opts.files.map(esc).join("<br>") : "Nothing"}</div></td>
    </tr></table></div></td></tr>
  <tr><td style="padding:4px 0 14px;">${buttonRow(L, button(L, opts.buttonLabel || `Open in ${L.name}`, `${opts.appUrl}/admin/timesheets/${sheet.id}`, "lg"), "center")}</td></tr>`
  const footer = `Sent for ${esc(sheet.user.name)}. Replying goes to ${esc(sheet.user.name.split(" ")[0])}.<br>Times are in ${esc(process.env.TZ || "Australia/Melbourne")}.`
  const html = shell(L, { title: subject, width: 640, rows: pageRows, footer, values: opts.values })

  const text = textOf(sheet, t, k, rows, subject, message)
  return { html, text, subject }
}

/** The day's last work row (leave rows don't carry the day's overtime note). */
function isLastOfDay(rows: ReturnType<typeof rowsOf>, r: ReturnType<typeof rowsOf>[number]) {
  const same = rows.filter((x) => x.date === r.date && !x.leave && !x.holiday)
  return same[same.length - 1] === r
}

function box(bg: string, fg: string, title: string, lines: string[], radius = 16) {
  return `<div style="background:${bg};color:${fg};border-radius:${radius}px;padding:14px 16px;">
    <div style="font-size:13px;font-weight:800;letter-spacing:0.06em;">${title}</div>
    ${lines.filter(Boolean).map((l) => `<div style="font-size:13px;line-height:1.45;padding-top:4px;">${esc(l)}</div>`).join("")}</div>`
}

function textOf(sheet: Sheet, t: WeekResult, k: EmailKind, rows: ReturnType<typeof rowsOf>, subject: string, message: string[][]) {
  const lines = [subject, ""]
  if (message.length) lines.push(paragraphsText(message), "")
  if (k.kind === "amended") lines.push(`AMENDED BY ADMIN. ${k.changes.join("; ")}${k.reason ? ` Reason: ${k.reason}` : ""}`, "")
  if (k.kind === "ignore") lines.push(`PLEASE IGNORE: sent back to ${sheet.user.name} for changes. A corrected one will follow.`, "")
  for (const r of rows) {
    const a = r.leave ? (r.unpaid ? "unpaid leave, not in the total" : "leave") : r.holiday ? "public holiday" : sheet.mode === "TOTALS" ? `${showHours(r.normalMin ?? 0)} normal, ${showHours(r.otMin ?? 0)} OT` : `${showTime(r.start)}–${showTime(r.finish)}${r.breakMin ? `, ${showBreak(r.breakMin)} break` : ""}`
    lines.push(`${r.first ? dayShort(r.date).padEnd(7) : "       "} ${r.job} · ${a} · ${showHours(r.hoursMin)}h`)
  }
  const unpaid = unpaidOf(sheet)
  const leave = leaveOf(sheet) - unpaid
  lines.push("", `Total ${hoursLabel(paidOf(sheet, t))} (normal ${hoursLabel(t.normalMin)}, overtime ${hoursLabel(t.otMin)}${leave ? `, leave ${hoursLabel(leave)}` : ""})${unpaid ? `. Unpaid leave, not in the total: ${hoursLabel(unpaid)}` : ""}`)
  return lines.join("\n")
}

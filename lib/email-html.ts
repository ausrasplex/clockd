import "server-only"
import { dateShort, dayShort, hoursLabel, periodWord, showBreak, showHours, showTime } from "@/lib/hours"
import { addonLabel, addonsOf, daysWorked, endOf, periodNoun, rowsOf, weeksOf, type Sheet } from "@/lib/timesheets"
import type { WeekResult } from "@/lib/hours"

// The timesheet email, as in the mockup: table layout and inline styles only, so it looks the same in every
// mail app. Colours are the Soft look's. The icon is attached inline (cid:clockd-icon) by lib/mail.ts.

export type EmailKind =
  | { kind: "sent" }
  | { kind: "amended"; changes: string[]; reason: string; previousSentAt: Date | null }
  | { kind: "ignore"; note: string; previousSentAt: Date | null }

const C = { bg: "#f1f1f4", card: "#ffffff", ink: "#1f1c3b", muted: "#6b6985", line: "#ececf2", hero: "#2b2849", heroMuted: "#d8d6ea", a1: "#b8a5fa", a2: "#fddcb4", a3: "#e8fb4f", peach: "#fddcb4", red: "#fbe3e2", redInk: "#7d1d17" }
const FONT = "'Plus Jakarta Sans', 'Segoe UI', Helvetica, Arial, sans-serif"

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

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
  return `${pre}Timesheet · ${sheet.user.name} · ${sheet.periodDays === 14 ? "fortnight" : "w/e"} ${sheet.periodDays === 14 ? "ending " : ""}${dateShort(endOf(sheet), true)} · ${hoursLabel(t.totalMin)}`
}

export function fileBase(sheet: Sheet) {
  const name = sheet.user.name.trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "timesheet"
  return `${name}-${endOf(sheet)}`
}

export function renderEmail(sheet: Sheet, t: WeekResult, k: EmailKind, opts: { appUrl: string; files: string[]; split?: boolean; subject?: string }) {
  const end = endOf(sheet)
  const word = periodWord(sheet.periodDays)
  const totals = sheet.mode === "TOTALS"
  const dim = k.kind === "ignore" ? "opacity:0.55;" : ""
  const rows = rowsOf(sheet)
  const leaveMin = rows.filter((r) => r.leave).reduce((a, r) => a + r.hoursMin, 0)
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
        ])
      : k.kind === "ignore"
        ? box(C.red, C.redInk, "PLEASE IGNORE THIS TIMESHEET", [
            `It was sent back to ${sheet.user.name} for changes. A corrected one will follow; don't pay from the version sent ${k.previousSentAt ? when(k.previousSentAt) : "earlier"}.`,
            k.note ? `What needs fixing: “${k.note}”` : "",
          ])
        : ""

  const tile = (bg: string, label: string, value: string, sub = "") =>
    `<td width="33%" style="padding:0 4px;"><div style="background:${bg};border-radius:16px;padding:12px 14px;color:${C.ink};">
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
      const a = r.leave ? "Leave" : totals ? showHours(r.normalMin ?? 0) : `${showTime(r.start)} – ${showTime(r.finish)}`
      const b = r.leave ? "" : totals ? (r.otMin ? showHours(r.otMin) : "–") : r.breakMin != null ? (r.breakMin ? `${r.breakMin}m` : "–") : ""
      const dayOt = otByDay.get(r.date) ?? 0
      const note = [r.note, !totals && isLastOfDay(rs, r) && dayOt ? `${showHours(dayOt)}h overtime` : ""].filter(Boolean).join(" · ")
      return `<tr>
        <td valign="top" style="${border}padding:9px 8px 9px 0;font-weight:800;white-space:nowrap;">${newDay ? dayShort(r.date) : ""}</td>
        <td valign="top" style="${border}padding:9px 8px;"><div style="font-weight:700;">${esc(r.job)}${r.leave ? ` <span style="font-size:11px;font-weight:700;background:${C.a1};border-radius:999px;padding:1px 7px;">LEAVE</span>` : ""}</div>${note ? `<div style="font-size:12px;color:${C.muted};">${esc(note)}</div>` : ""}</td>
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

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subjectOf(sheet, t, k, opts.subject))}</title></head>
<body style="margin:0;padding:0;background:${C.bg};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;font-family:${FONT};font-size:14px;color:${C.ink};">
  <tr><td style="padding:0 0 18px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td><img src="cid:clockd-icon" width="36" height="36" alt="" style="display:block;border-radius:9px;"></td>
    <td style="padding-left:10px;font-size:18px;font-weight:800;">Clock'd</td></tr></table></td></tr>
  ${banner ? `<tr><td style="padding:0 0 18px;">${banner}</td></tr>` : ""}
  <tr><td style="padding:0 0 18px;${dim}"><div style="background:${C.hero};border-radius:24px;padding:22px;color:#ffffff;">
    <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.a1};">Timesheet · ${word} ending ${dayShort(end).split(" ")[0]} ${dateShort(end, true)}</div>
    <div style="font-size:26px;font-weight:800;letter-spacing:-0.02em;padding:4px 0;">${esc(sheet.user.name)}</div>
    <div style="font-size:13px;color:${C.heroMuted};padding-bottom:16px;">Sent ${sheet.sentAt ? when(sheet.sentAt) : when(new Date())}${sheet.amendedAt ? ` · amended ${when(sheet.amendedAt)}` : ""}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 -4px;"><tr>
      ${tile(C.a1, "Total hours", hoursLabel(t.totalMin), leaveMin ? `Plus ${showHours(leaveMin)}h leave` : "")}
      ${tile(C.a2, "Days worked", String(daysWorked(sheet)))}
      ${tile(C.a3, "Overtime", hoursLabel(t.otMin), otLine)}
    </tr></table></div></td></tr>
  <tr><td style="padding:0 0 18px;${dim}"><div style="background:${C.card};border-radius:24px;padding:8px 20px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;color:${C.ink};border-collapse:collapse;">
      <tr>${th("Day", "left", "64px")}${th("Job / site")}${th(totals ? "Normal" : "Time", "left", "104px")}${th(totals ? "Overtime" : "Break", "left", "60px")}${th("Hours", "right", "52px")}</tr>
      ${body || `<tr><td colspan="5" style="border-top:1px solid ${C.line};padding:12px 0;color:${C.muted};">No hours this ${word}</td></tr>`}
      <tr><td colspan="4" style="border-top:2px solid ${C.ink};padding:12px 8px 4px 0;font-weight:800;">${periodNoun(sheet.periodDays)} total${t.otMin ? ` <span style="font-weight:600;color:${C.muted};">incl. ${showHours(t.otMin)}h overtime</span>` : ""}</td>
        <td align="right" style="border-top:2px solid ${C.ink};padding:12px 0 4px 8px;font-size:16px;font-weight:800;">${hoursLabel(t.totalMin)}</td></tr>
    </table></div></td></tr>
  <tr><td style="padding:0 0 18px;${dim}"><div style="background:${C.card};border-radius:24px;padding:18px 20px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;color:${C.ink};"><tr>
      <td valign="top" width="50%"><div style="font-size:12px;font-weight:700;color:${C.muted};padding-bottom:4px;">Add-ons</div><div style="font-weight:700;">${addonText}</div></td>
      <td valign="top" width="50%"><div style="font-size:12px;font-weight:700;color:${C.muted};padding-bottom:4px;">Attached</div><div style="font-weight:700;">${opts.files.length ? opts.files.map(esc).join("<br>") : "Nothing"}</div></td>
    </tr></table></div></td></tr>
  <tr><td align="center" style="padding:4px 0 14px;"><a href="${esc(opts.appUrl)}/admin/timesheets/${sheet.id}" style="display:inline-block;background:${C.hero};color:#ffffff;border-radius:999px;padding:14px 26px;font-size:15px;font-weight:700;text-decoration:none;">Open in Clock'd</a></td></tr>
  <tr><td align="center" style="font-size:12px;color:${C.muted};line-height:1.5;">Sent by Clock'd for ${esc(sheet.user.name)}. Replying goes to ${esc(sheet.user.name.split(" ")[0])}.<br>Times are in ${esc(process.env.TZ || "Australia/Melbourne")}.</td></tr>
</table></td></tr></table></body></html>`

  const text = textOf(sheet, t, k, rows, subjectOf(sheet, t, k, opts.subject))
  return { html, text, subject: subjectOf(sheet, t, k, opts.subject) }
}

/** The day's last work row (leave rows don't carry the day's overtime note). */
function isLastOfDay(rows: ReturnType<typeof rowsOf>, r: ReturnType<typeof rowsOf>[number]) {
  const same = rows.filter((x) => x.date === r.date && !x.leave)
  return same[same.length - 1] === r
}

function box(bg: string, fg: string, title: string, lines: string[]) {
  return `<div style="background:${bg};color:${fg};border-radius:16px;padding:14px 16px;">
    <div style="font-size:13px;font-weight:800;letter-spacing:0.06em;">${title}</div>
    ${lines.filter(Boolean).map((l) => `<div style="font-size:13px;line-height:1.45;padding-top:4px;">${esc(l)}</div>`).join("")}</div>`
}

function textOf(sheet: Sheet, t: WeekResult, k: EmailKind, rows: ReturnType<typeof rowsOf>, subject: string) {
  const lines = [subject, ""]
  if (k.kind === "amended") lines.push(`AMENDED BY ADMIN. ${k.changes.join("; ")}${k.reason ? ` Reason: ${k.reason}` : ""}`, "")
  if (k.kind === "ignore") lines.push(`PLEASE IGNORE: sent back to ${sheet.user.name} for changes. A corrected one will follow.`, "")
  for (const r of rows) {
    const a = sheet.mode === "TOTALS" ? `${showHours(r.normalMin ?? 0)} normal, ${showHours(r.otMin ?? 0)} OT` : `${showTime(r.start)}–${showTime(r.finish)}${r.breakMin ? `, ${showBreak(r.breakMin)} break` : ""}`
    lines.push(`${r.first ? dayShort(r.date).padEnd(7) : "       "} ${r.job} · ${a} · ${showHours(r.hoursMin)}h`)
  }
  lines.push("", `Total ${hoursLabel(t.totalMin)} (normal ${hoursLabel(t.normalMin)}, overtime ${hoursLabel(t.otMin)})`)
  return lines.join("\n")
}

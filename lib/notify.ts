import "server-only"
import { appUrl, sendMail } from "@/lib/mail"
import type { SettingsRow } from "@/lib/settings"

// Short emails to people (invites, password resets, "your timesheet was sent back / changed"), in the Soft look.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

export function simpleEmail(opts: { title: string; lines: string[]; button?: { label: string; href: string }; footer?: string }) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#f1f1f4;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f1f4;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="520" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;font-family:'Plus Jakarta Sans','Segoe UI',Helvetica,Arial,sans-serif;color:#1f1c3b;">
  <tr><td style="padding:0 0 18px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td><img src="cid:clockd-icon" width="36" height="36" alt="" style="display:block;border-radius:9px;"></td>
    <td style="padding-left:10px;font-size:18px;font-weight:800;">Clock'd</td></tr></table></td></tr>
  <tr><td style="background:#ffffff;border-radius:24px;padding:24px;">
    <div style="font-size:22px;font-weight:800;letter-spacing:-0.02em;padding-bottom:10px;">${esc(opts.title)}</div>
    ${opts.lines.map((l) => `<div style="font-size:14px;line-height:1.5;padding-bottom:8px;">${esc(l)}</div>`).join("")}
    ${opts.button ? `<div style="padding-top:10px;"><a href="${esc(opts.button.href)}" style="display:inline-block;background:#2b2849;color:#ffffff;border-radius:999px;padding:14px 24px;font-size:15px;font-weight:700;text-decoration:none;">${esc(opts.button.label)}</a></div>` : ""}
  </td></tr>
  ${opts.footer ? `<tr><td align="center" style="padding:16px 0 0;font-size:12px;color:#6b6985;">${esc(opts.footer)}</td></tr>` : ""}
</table></td></tr></table></body></html>`
  const text = [opts.title, "", ...opts.lines, ...(opts.button ? ["", `${opts.button.label}: ${opts.button.href}`] : []), ...(opts.footer ? ["", opts.footer] : [])].join("\n")
  return { html, text }
}

export async function sendInviteEmail(s: SettingsRow, to: string, token: string, role: "ADMIN" | "WORKER", from: string) {
  const link = `${appUrl()}/invite/${token}`
  const m = simpleEmail({
    title: "You're invited to Clock'd",
    lines: [
      `${from} has invited you to Clock'd${role === "ADMIN" ? " as an admin" : ""}.`,
      role === "ADMIN" ? "You'll see everyone's timesheets and manage people and settings." : "You'll log your hours each week and press Send; your timesheet goes straight to payroll.",
      "The link works once and expires in 7 days.",
    ],
    button: { label: "Set Your Password", href: link },
    footer: "Not expecting this? You can ignore it.",
  })
  await sendMail(s, { to, subject: "You're invited to Clock'd", ...m })
}

export async function sendResetEmail(s: SettingsRow, to: string, token: string) {
  const m = simpleEmail({
    title: "Set a new password",
    lines: ["An admin made you a link to choose a new Clock'd password. It works once and expires in 24 hours."],
    button: { label: "Choose a New Password", href: `${appUrl()}/reset/${token}` },
    footer: "Didn't ask for this? Tell your admin.",
  })
  await sendMail(s, { to, subject: "Your Clock'd password", ...m })
}

export async function tellWorker(s: SettingsRow, to: string, sheetId: string, title: string, lines: string[]) {
  const m = simpleEmail({ title, lines, button: { label: "Open in Clock'd", href: `${appUrl()}/timesheets/${sheetId}` } })
  await sendMail(s, { to, subject: title, ...m })
}

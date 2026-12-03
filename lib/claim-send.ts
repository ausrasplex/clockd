import "server-only"
import { db } from "@/lib/db"
import { addresses, appUrl, MailError, sendMail, type Attachment } from "@/lib/mail"
import { getSettings } from "@/lib/settings"
import { dayShort } from "@/lib/hours"
import { plainMoney, showMoney } from "@/lib/money"
import { claimRef, downloadName, newClaimLink } from "@/lib/claims"
import { claimSpan, dateOf, loadClaim, paidLabel, type FullClaim } from "@/lib/claim-data"
import { claimPdf } from "@/lib/claim-pdf"
import { readReceiptFile } from "@/lib/receipts/files"

// Emailing a claim to accounts. The summary PDF and CSV always go; the receipt files go too while they fit under
// Settings' limit. Every email links to the claim's private page (Download All), so big claims still arrive whole.

const C = { bg: "#f1f1f4", card: "#ffffff", ink: "#1f1c3b", muted: "#6b6985", line: "#ececf2", hero: "#2b2849", heroMuted: "#d8d6ea", a1: "#b8a5fa", a2: "#fddcb4", a3: "#e8fb4f" }
const FONT = "'Plus Jakarta Sans', 'Segoe UI', Helvetica, Arial, sans-serif"
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
const day = (d: Date) => d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: process.env.TZ || "Australia/Melbourne" })

export function claimBase(c: FullClaim) {
  return `${c.user.name.trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "claim"}-claim-${claimRef(c.id)}`
}

export function claimCsv(c: FullClaim) {
  const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const head = ["Claim", "Person", "Date", "Store", "Category", "Job or site", "Paid with", "Card", "Total", "GST", "Owed", "ABN", "Note", "File"]
  const rows = c.receipts.map((r, i) => [
    claimRef(c.id),
    c.user.name,
    dateOf(r),
    r.store,
    r.category,
    r.jobLabel,
    r.paidWith === "CASH" ? "Cash" : r.paidWith === "PERSONAL_CARD" ? "Personal Card" : "Business Card",
    r.card ? `${r.card.name} ${r.card.last4}` : "",
    plainMoney(r.totalCents),
    plainMoney(r.gstCents),
    plainMoney(r.paidWith === "BUSINESS_CARD" ? 0 : r.totalCents),
    r.abn,
    r.note,
    downloadName(i + 1, r.store, r.mime === "application/pdf" ? "pdf" : "jpg"),
  ])
  return [head, ...rows].map((r) => r.map((v) => q(String(v))).join(",")).join("\r\n") + "\r\n"
}

export type ClaimEmailKind = "sent" | "resent" | "resend"

/** Emails a claim to accounts. Keeps the result on the claim. */
export async function emailClaim(claimId: string, kind: ClaimEmailKind) {
  const s = await getSettings()
  let c = await loadClaim(claimId)
  if (!c) throw new Error("That claim doesn't exist.")
  const to = addresses(s.claimsTo || s.sendTo)
  const fail = async (error: string) => {
    await db.claim.update({ where: { id: claimId }, data: { emailStatus: "FAILED", emailError: error } })
    return { ok: false as const, error }
  }
  if (!to.length) return fail("No address is set for claims (Settings › Receipts)")

  // a link that's still good is kept; otherwise a fresh one
  if (!c.linkToken || !c.linkExpires || c.linkExpires < new Date(Date.now() + 86400_000)) {
    await newClaimLink(claimId, s.linkDays)
    c = (await loadClaim(claimId))!
  }
  const link = `${appUrl()}/c/${c.linkToken}`
  const base = claimBase(c)
  const attachments: Attachment[] = [
    { filename: `${base}.pdf`, content: await claimPdf(c, s.companyName.trim()), contentType: "application/pdf" },
    { filename: `${base}.csv`, content: claimCsv(c), contentType: "text/csv" },
  ]
  const fileBytes = c.receipts.reduce((a, r) => a + r.size, 0)
  const fits = fileBytes <= s.attachLimitMb * 1024 * 1024
  if (fits) {
    for (const [i, r] of c.receipts.entries()) {
      attachments.push({ filename: downloadName(i + 1, r.store, r.mime === "application/pdf" ? "pdf" : "jpg"), content: await readReceiptFile(r.file), contentType: r.mime })
    }
  }

  const pre = kind === "resent" ? "[CORRECTED] " : ""
  const subject = `${pre}Expense claim · ${c.user.name} · ${c.receipts.length} receipt${c.receipts.length === 1 ? "" : "s"} · ${showMoney(c.owedCents)} to reimburse`
  const files = attachments.map((a) => a.filename)
  const html = claimHtml(c, { link, fits, fileBytes, files, kind, until: c.linkExpires!, company: s.companyName.trim() })
  const text = [
    subject,
    "",
    ...c.receipts.map((r, i) => `${i + 1}. ${dateOf(r)} ${r.store} · ${paidLabel(r)} · ${showMoney(r.totalCents)} (GST ${showMoney(r.gstCents)})${r.jobLabel ? ` · ${r.jobLabel}` : ""}`),
    "",
    `To reimburse ${showMoney(c.owedCents)} · business cards ${showMoney(c.cardCents)} · GST ${showMoney(c.gstCents)} · total ${showMoney(c.totalCents)}`,
    fits ? "" : `The receipts are too big to attach (${mb(fileBytes)}).`,
    `Receipts and Download All: ${link} (until ${day(c.linkExpires!)})`,
  ].join("\n")
  try {
    await sendMail(s, { to, cc: addresses(s.claimsCc), replyTo: `${c.user.name} <${c.user.email}>`, subject, html, text, attachments })
  } catch (e) {
    return fail(e instanceof MailError ? e.message : "The email couldn't be sent.")
  }
  await db.claim.update({ where: { id: claimId }, data: { emailStatus: "DELIVERED", emailError: null } })
  return { ok: true as const }
}

function claimHtml(c: FullClaim, o: { link: string; fits: boolean; fileBytes: number; files: string[]; kind: ClaimEmailKind; until: Date; company: string }) {
  const tile = (bg: string, label: string, value: string, sub: string) =>
    `<td width="33%" style="padding:0 4px;"><div style="background:${bg};border-radius:16px;padding:12px 14px;color:${C.ink};"><div style="font-size:12px;font-weight:700;">${label}</div><div style="font-size:24px;font-weight:800;line-height:1.2;">${value}</div><div style="font-size:11px;font-weight:600;">${esc(sub)}</div></div></td>`
  const th = (l: string, align = "left", w = "") => `<th align="${align}" style="padding:12px 8px 8px 0;font-size:12px;font-weight:700;color:${C.muted};${w ? `width:${w};` : ""}">${l}</th>`
  const personal = c.receipts.filter((r) => r.paidWith === "PERSONAL_CARD").reduce((a, r) => a + r.totalCents, 0)
  const cash = c.receipts.filter((r) => r.paidWith === "CASH").reduce((a, r) => a + r.totalCents, 0)
  const cards = [...new Set(c.receipts.filter((r) => r.paidWith === "BUSINESS_CARD").map((r) => (r.card ? `${r.card.name} ${r.card.last4}` : "Business card")))]
  const rows = c.receipts
    .map(
      (r) => `<tr>
      <td valign="top" style="border-top:1px solid ${C.line};padding:10px 8px 10px 0;font-weight:800;white-space:nowrap;">${dayShort(dateOf(r))}</td>
      <td valign="top" style="border-top:1px solid ${C.line};padding:10px 8px;"><div style="font-weight:700;">${esc(r.store)}</div><div style="font-size:12px;color:${C.muted};">${esc([r.category, r.note].filter(Boolean).join(" · "))}</div></td>
      <td valign="top" style="border-top:1px solid ${C.line};padding:10px 8px;">${esc(r.jobLabel || "–")}</td>
      <td valign="top" style="border-top:1px solid ${C.line};padding:10px 8px;color:${C.muted};">${esc(paidLabel(r))}</td>
      <td valign="top" align="right" style="border-top:1px solid ${C.line};padding:10px 0 10px 8px;font-weight:800;white-space:nowrap;">${showMoney(r.totalCents)}<div style="font-size:11px;font-weight:600;color:${C.muted};">GST ${showMoney(r.gstCents)}</div></td></tr>`
    )
    .join("")
  const banner =
    o.kind === "resent"
      ? `<tr><td style="padding:0 0 18px;"><div style="background:${C.a2};border-radius:16px;padding:14px 16px;font-size:13px;font-weight:700;">CORRECTED: this replaces the claim sent back for changes${c.sentBackWhy ? ` (“${esc(c.sentBackWhy)}”)` : ""}.</div></td></tr>`
      : ""
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Expense claim</title></head>
<body style="margin:0;padding:0;background:${C.bg};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;font-family:${FONT};font-size:14px;color:${C.ink};">
  <tr><td style="padding:0 0 18px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td><img src="cid:clockd-icon" width="36" height="36" alt="" style="display:block;border-radius:9px;"></td><td style="padding-left:10px;font-size:18px;font-weight:800;">Clock'd</td></tr></table></td></tr>
  ${banner}
  <tr><td style="padding:0 0 18px;"><div style="background:${C.hero};border-radius:24px;padding:22px;color:#ffffff;">
    <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.a1};">Expense claim · ${esc(claimSpan(c))}</div>
    <div style="font-size:26px;font-weight:800;letter-spacing:-0.02em;padding:4px 0;">${esc(c.user.name)}</div>
    <div style="font-size:13px;color:${C.heroMuted};padding-bottom:16px;">Sent ${c.sentAt ? day(c.sentAt) : day(new Date())} · ${claimRef(c.id)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 -4px;"><tr>
      ${tile(C.a1, "To reimburse", showMoney(c.owedCents), [personal ? `Personal card ${showMoney(personal)}` : "", cash ? `cash ${showMoney(cash)}` : ""].filter(Boolean).join(" · ") || "Nothing owed")}
      ${tile(C.a2, "On business cards", showMoney(c.cardCents), cards.join(", ") || "None")}
      ${tile(C.a3, "GST included", showMoney(c.gstCents), `Total ${showMoney(c.totalCents)}`)}
    </tr></table></div></td></tr>
  <tr><td style="padding:0 0 18px;"><div style="background:${C.card};border-radius:24px;padding:8px 20px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;color:${C.ink};border-collapse:collapse;">
      <tr>${th("Date", "left", "56px")}${th("Store and note")}${th("Job or site", "left", "140px")}${th("Paid with", "left", "92px")}${th("Amount", "right", "70px")}</tr>
      ${rows}
      <tr><td colspan="4" style="border-top:2px solid ${C.ink};padding:12px 8px 4px 0;font-weight:800;">Total · ${c.receipts.length} receipt${c.receipts.length === 1 ? "" : "s"}</td><td align="right" style="border-top:2px solid ${C.ink};padding:12px 0 4px 8px;font-size:16px;font-weight:800;">${showMoney(c.totalCents)}</td></tr>
    </table></div></td></tr>
  <tr><td style="padding:0 0 18px;"><div style="background:${C.card};border-radius:24px;padding:18px 20px;">
    <div style="font-size:15px;font-weight:800;">${o.fits ? `Receipts: ${c.receipts.length} file${c.receipts.length === 1 ? "" : "s"}, ${mb(o.fileBytes)}` : `The receipts are too big to attach (${mb(o.fileBytes)})`}</div>
    <div style="font-size:13px;color:${C.muted};line-height:1.45;padding:4px 0 14px;">${o.fits ? "Attached, and on the claim page with Download All." : "Open the claim to see each receipt, or press Download All for one ZIP."} The link works until ${day(o.until)}.</div>
    <a href="${esc(o.link)}" style="display:inline-block;background:${C.hero};color:#ffffff;border-radius:999px;padding:12px 22px;font-size:14px;font-weight:700;text-decoration:none;">Open Claim Files</a>
  </div></td></tr>
  <tr><td style="font-size:12px;color:${C.muted};line-height:1.6;"><b style="color:${C.ink};">Attached</b><br>${o.files.map(esc).join(" · ")}<br><br>Reply to this email to reach ${esc(c.user.name.split(" ")[0])}. Sent by Clock'd${o.company ? ` for ${esc(o.company)}` : ""}.</td></tr>
</table></td></tr></table></body></html>`
}

/** Tells the worker their claim was sent back (with why) or paid. Best effort: a failure here doesn't undo anything. */
export async function notifyClaimOwner(claimId: string, what: "back" | "paid") {
  const s = await getSettings()
  const c = await loadClaim(claimId)
  if (!c) return
  const first = c.user.name.split(" ")[0]
  const subject = what === "back" ? `Your expense claim ${claimRef(c.id)} needs a change` : `Your expense claim ${claimRef(c.id)} has been paid`
  const lines =
    what === "back"
      ? [`Hi ${first},`, `Your claim was sent back${c.sentBackWhy ? `: “${c.sentBackWhy}”` : "."}`, "Fix it in Receipts, then send it again."]
      : [`Hi ${first},`, `Your claim for ${showMoney(c.paidCents ?? c.owedCents)} was paid${c.paidAt ? ` on ${day(c.paidAt)}` : ""}${c.paidRef ? ` (${c.paidRef})` : ""}.`]
  const html = `<div style="font-family:${FONT};font-size:15px;color:${C.ink};line-height:1.5;">${lines.map((l) => `<p>${esc(l)}</p>`).join("")}<p><a href="${appUrl()}/receipts" style="display:inline-block;background:${C.hero};color:#fff;border-radius:999px;padding:12px 22px;font-weight:700;text-decoration:none;">Open Receipts</a></p></div>`
  await sendMail(s, { to: c.user.email, subject, html, text: `${lines.join("\n")}\n\n${appUrl()}/receipts` }).catch((e) => console.warn("Claim notice not sent:", e instanceof Error ? e.message : e))
}

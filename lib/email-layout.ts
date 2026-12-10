// The look every email shares: header (logo and/or name), the brand colour on bands and buttons, the footer.
// Tables and inline styles only, so it holds up in Outlook and Gmail. No server imports (the editor previews with it).

import { fillBody, fillLine, type EmailBrand, type TemplateText } from "./email-templates.ts"

export const SOFT = { bg: "#f1f1f4", card: "#ffffff", ink: "#1f1c3b", muted: "#6b6985", line: "#ececf2", hero: "#2b2849", heroMuted: "#d8d6ea", a1: "#b8a5fa", a2: "#fddcb4", a3: "#e8fb4f", red: "#fbe3e2", redInk: "#7d1d17" }
export const FONT = "'Plus Jakarta Sans', 'Segoe UI', Helvetica, Arial, sans-serif"

/** The image in the header. src is cid:brand-logo when sending (lib/mail.ts attaches it), a data URL in previews. */
export type Logo = { src: string; width: number; height: number; round: boolean }

/** Everything an email needs to draw the brand. */
export type Look = {
  name: string
  header: EmailBrand["header"]
  logo: Logo | null
  footer: string
  accent: string // header band and buttons
  onAccent: string // text on the accent
  accentMuted: string // quieter text on the accent
  eyebrow: string // the small capitals on the band
  tiles: [string, string, string]
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const hexOf = (c: number[]) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")
/** a mixed toward b by t (0–1). */
export const mix = (a: string, b: string, t: number) => hexOf(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t))
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
/** White or ink, whichever reads better on this colour. */
export const textOn = (hex: string) => (contrast(hex, "#ffffff") >= contrast(hex, SOFT.ink) ? "#ffffff" : SOFT.ink)

/**
 * Works out the look from the saved brand. company: the company name, colour and logo from PDF Layouts.
 * logos: the two possible header images, already sized.
 */
export function lookOf(b: EmailBrand, company: { name: string; color: string }, logos: { clockd: Logo; company: Logo | null }): Look {
  const isCo = b.look === "company"
  const name = b.name || (isCo && company.name) || "Clock'd"
  const accent = b.accent || (isCo ? company.color : SOFT.hero)
  const on = textOn(accent)
  const plain = accent === SOFT.hero
  return {
    name,
    header: b.header,
    logo: isCo ? logos.company : logos.clockd,
    footer: b.footer,
    accent,
    onAccent: on,
    accentMuted: plain ? SOFT.heroMuted : mix(on, accent, 0.25),
    eyebrow: plain ? SOFT.a1 : mix(on, accent, 0.15),
    tiles: b.tiles === "tint" ? [mix(accent, "#ffffff", 0.72), mix(accent, "#ffffff", 0.82), mix(accent, "#ffffff", 0.9)] : [SOFT.a1, SOFT.a2, SOFT.a3],
  }
}

/** Placeholders every email has. */
export const commonValues = (look: Look, company: string) => ({ app: look.name, company: company || look.name })

function headerHtml(l: Look) {
  const img = l.logo && l.header !== "name" ? `<td><img src="${esc(l.logo.src)}" width="${l.logo.width}" height="${l.logo.height}" alt="${esc(l.name)}" style="display:block;border:0;${l.logo.round ? "border-radius:9px;" : ""}"></td>` : ""
  const name = l.header !== "logo" || !l.logo ? `<td style="${img ? "padding-left:10px;" : ""}font-size:18px;font-weight:800;color:${SOFT.ink};">${esc(l.name)}</td>` : ""
  return `<tr><td style="padding:0 0 18px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${img}${name}</tr></table></td></tr>`
}

export function button(l: Look, label: string, href: string, size: "md" | "lg" = "md") {
  const pad = size === "lg" ? "14px 26px;font-size:15px" : "12px 22px;font-size:14px"
  return `<a href="${esc(href)}" style="display:inline-block;background:${l.accent};color:${l.onAccent};border-radius:999px;padding:${pad};font-weight:700;text-decoration:none;">${esc(label)}</a>`
}

/** The page around an email's rows: background, width, header, then the footer line. */
export function shell(l: Look, o: { title: string; width: 520 | 640; rows: string; footer?: string; values: Record<string, string> }) {
  const brandFooter = l.footer ? fillLine(l.footer, o.values) : ""
  const foot = [o.footer, brandFooter && esc(brandFooter)].filter(Boolean).join("<br>")
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:${SOFT.bg};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SOFT.bg};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="${o.width}" cellpadding="0" cellspacing="0" style="max-width:${o.width}px;width:100%;font-family:${FONT};font-size:14px;color:${SOFT.ink};">
  ${headerHtml(l)}
  ${o.rows}
  ${foot ? `<tr><td align="center" style="padding:16px 0 0;font-size:12px;color:${SOFT.muted};line-height:1.6;">${foot}</td></tr>` : ""}
</table></td></tr></table></body></html>`
}

/** The edited message as HTML paragraphs (line breaks kept). */
export const paragraphsHtml = (ps: string[][], style = "font-size:14px;line-height:1.5;padding-bottom:8px;") =>
  ps.map((p) => `<div style="${style}">${p.map(esc).join("<br>")}</div>`).join("")

export const paragraphsText = (ps: string[][]) => ps.map((p) => p.join("\n")).join("\n\n")

/** A short email to a person: heading, message, button. */
export function noticeEmail(l: Look, text: TemplateText, values: Record<string, string>, o: { href?: string; footer?: string }) {
  const subject = fillLine(text.subject ?? "", values) || fillLine(text.heading ?? "", values)
  const heading = fillLine(text.heading ?? "", values)
  const body = fillBody(text.body ?? "", values)
  const label = text.button != null ? fillLine(text.button, values) : ""
  const rows = `<tr><td style="background:${SOFT.card};border-radius:24px;padding:24px;">
    ${heading ? `<div style="font-size:22px;font-weight:800;letter-spacing:-0.02em;padding-bottom:10px;">${esc(heading)}</div>` : ""}
    ${paragraphsHtml(body)}
    ${o.href && label ? `<div style="padding-top:10px;">${button(l, label, o.href, "lg")}</div>` : ""}
  </td></tr>`
  const html = shell(l, { title: subject, width: 520, rows, footer: o.footer ? esc(o.footer) : undefined, values })
  const brandFooter = l.footer ? fillLine(l.footer, values) : ""
  const plain = [heading, "", paragraphsText(body), ...(o.href && label ? ["", `${label}: ${o.href}`] : []), ...(o.footer ? ["", o.footer] : []), ...(brandFooter ? ["", brandFooter] : [])].join("\n")
  return { subject, html, text: plain }
}

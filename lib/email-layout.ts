// The look every email shares: header (logo and/or name), the brand colour on bands and buttons, the footer.
// Tables and inline styles only, so it holds up in Outlook and Gmail. No server imports (the editor previews with it).

import { fillBody, fillLine, FONTS, type Align, type EmailBrand, type TemplateText } from "./email-templates.ts"

export const SOFT = { bg: "#f1f1f4", card: "#ffffff", ink: "#1f1c3b", muted: "#6b6985", line: "#ececf2", hero: "#2b2849", heroMuted: "#d8d6ea", a1: "#b8a5fa", a2: "#fddcb4", a3: "#e8fb4f", red: "#fbe3e2", redInk: "#7d1d17" }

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
  font: string // CSS font stack
  page: { bg: string; ink: string; muted: string } // behind the cards: the header name and footer sit on it
  radius: { card: number; tile: number; button: number }
  buttonFill: EmailBrand["buttonFill"]
  align: { header: Align; heading: Align; content: Align; button: Align | "auto" }
}

const RADIUS = { round: { card: 24, tile: 16 }, soft: { card: 10, tile: 8 }, square: { card: 0, tile: 0 } }
const BUTTON = { pill: 999, rounded: 8, square: 0 }

/** text-align for a part of the email ("" when left, the default). */
export const ta = (a: Align) => (a === "center" ? "text-align:center;" : "")
/** Where a button sits: the brand's choice, or this email's own when the brand says auto. */
export const buttonAlign = (l: Look, own: Align) => (l.align.button === "auto" ? own : l.align.button)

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
    font: FONTS[b.font].stack,
    page: pageOf(b.background || SOFT.bg),
    radius: { ...RADIUS[b.corners], button: BUTTON[b.button] },
    buttonFill: b.buttonFill,
    align: { header: b.alignHeader, heading: b.alignHeading, content: b.alignContent, button: b.alignButton },
  }
}

function pageOf(bg: string) {
  if (bg === SOFT.bg) return { bg, ink: SOFT.ink, muted: SOFT.muted }
  const ink = textOn(bg)
  return { bg, ink, muted: mix(ink, bg, 0.35) }
}

/** Placeholders every email has. */
export const commonValues = (look: Look, company: string) => ({ app: look.name, company: company || look.name })

function headerHtml(l: Look) {
  const img = l.logo && l.header !== "name" ? `<td><img src="${esc(l.logo.src)}" width="${l.logo.width}" height="${l.logo.height}" alt="${esc(l.name)}" style="display:block;border:0;${l.logo.round ? "border-radius:9px;" : ""}"></td>` : ""
  const name = l.header !== "logo" || !l.logo ? `<td style="${img ? "padding-left:10px;" : ""}font-size:18px;font-weight:800;color:${l.page.ink};">${esc(l.name)}</td>` : ""
  const centre = l.align.header === "center"
  return `<tr><td${centre ? ' align="center"' : ""} style="padding:0 0 18px;"><table role="presentation" cellpadding="0" cellspacing="0"${centre ? ' align="center"' : ""}><tr>${img}${name}</tr></table></td></tr>`
}

/** A button. Solid: the brand colour; outline: a border in it (ink text when the colour is too pale to read). */
export function button(l: Look, label: string, href: string, size: "md" | "lg" = "md") {
  const outline = l.buttonFill === "outline"
  // an outline is 2px thinner inside so both kinds are the same size
  const pad = size === "lg" ? (outline ? "12px 24px" : "14px 26px") + ";font-size:15px" : (outline ? "10px 20px" : "12px 22px") + ";font-size:14px"
  const fill = outline ? `background:transparent;border:2px solid ${l.accent};color:${textOn(l.accent) === "#ffffff" ? l.accent : SOFT.ink};` : `background:${l.accent};color:${l.onAccent};`
  return `<a href="${esc(href)}" style="display:inline-block;${fill}border-radius:${l.radius.button}px;padding:${pad};font-weight:700;text-decoration:none;font-family:${l.font};">${esc(label)}</a>`
}

/** A button on its own line, placed by the brand's alignment (own: where this email puts it on auto). */
export const buttonRow = (l: Look, html: string, own: Align, style = "") => {
  const a = buttonAlign(l, own)
  return `<div style="${style}${ta(a)}">${html}</div>`
}

/** The page around an email's rows: background, width, header, then the footer line. */
export function shell(l: Look, o: { title: string; width: 520 | 640; rows: string; footer?: string; values: Record<string, string> }) {
  const brandFooter = l.footer ? fillLine(l.footer, o.values) : ""
  const foot = [o.footer, brandFooter && esc(brandFooter)].filter(Boolean).join("<br>")
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:${l.page.bg};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${l.page.bg};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="${o.width}" cellpadding="0" cellspacing="0" style="max-width:${o.width}px;width:100%;font-family:${l.font};font-size:14px;color:${SOFT.ink};">
  ${headerHtml(l)}
  ${o.rows}
  ${foot ? `<tr><td align="center" style="padding:16px 0 0;font-size:12px;color:${l.page.muted};line-height:1.6;">${foot}</td></tr>` : ""}
</table></td></tr></table></body></html>`
}

/** The edited message as HTML paragraphs (line breaks kept). */
const PARA = "font-size:14px;line-height:1.5;padding-bottom:8px;"
/** The style of a message paragraph (add ta() for alignment). */
export const MSG = PARA
export const paragraphsHtml = (ps: string[][], style = PARA) =>
  ps.map((p) => `<div style="${style}">${p.map(esc).join("<br>")}</div>`).join("")

export const paragraphsText = (ps: string[][]) => ps.map((p) => p.join("\n")).join("\n\n")

/** A short email to a person: heading, message, button. */
export function noticeEmail(l: Look, text: TemplateText, values: Record<string, string>, o: { href?: string; footer?: string }) {
  const subject = fillLine(text.subject ?? "", values) || fillLine(text.heading ?? "", values)
  const heading = fillLine(text.heading ?? "", values)
  const body = fillBody(text.body ?? "", values)
  const label = text.button != null ? fillLine(text.button, values) : ""
  const rows = `<tr><td style="background:${SOFT.card};border-radius:${l.radius.card}px;padding:24px;">
    ${heading ? `<div style="font-size:22px;font-weight:800;letter-spacing:-0.02em;padding-bottom:10px;${ta(l.align.heading)}">${esc(heading)}</div>` : ""}
    ${paragraphsHtml(body, PARA + ta(l.align.content))}
    ${o.href && label ? buttonRow(l, button(l, label, o.href, "lg"), "left", "padding-top:10px;") : ""}
  </td></tr>`
  const html = shell(l, { title: subject, width: 520, rows, footer: o.footer ? esc(o.footer) : undefined, values })
  const brandFooter = l.footer ? fillLine(l.footer, values) : ""
  const plain = [heading, "", paragraphsText(body), ...(o.href && label ? ["", `${label}: ${o.href}`] : []), ...(o.footer ? ["", o.footer] : []), ...(brandFooter ? ["", brandFooter] : [])].join("\n")
  return { subject, html, text: plain }
}

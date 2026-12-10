import "server-only"
import sharp from "sharp"
import { ICON_PNG_BASE64 } from "@/lib/icon-email"
import { brandOf, templatesOf, textOf, type TemplateKey } from "@/lib/email-templates"
import { commonValues, lookOf, type Logo, type Look } from "@/lib/email-layout"
import type { SettingsRow } from "@/lib/settings"

// The brand as it's sent: the look, the header image to attach inline (cid:brand-logo), and the sender name.

const CID = "brand-logo"
const CLOCKD = Buffer.from(ICON_PNG_BASE64, "base64")

type Img = { png: Buffer; width: number; height: number }
let companyCache: { key: string; img: Img | null } | null = null

/** The company logo as a PNG at 2× for a 40px-high header (up to 200px wide). Cached until Settings change. */
async function companyLogo(s: SettingsRow): Promise<Img | null> {
  if (!s.companyLogo) return null
  const key = `${s.updatedAt.getTime()}:${s.companyLogo.length}`
  if (companyCache?.key === key) return companyCache.img
  let img: Img | null = null
  try {
    const { data, info } = await sharp(Buffer.from(s.companyLogo)).resize({ height: 80, width: 400, fit: "inside", withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true })
    img = { png: data, width: Math.max(1, Math.round(info.width / 2)), height: Math.max(1, Math.round(info.height / 2)) }
  } catch {
    img = null // a logo sharp can't read: the header shows the name instead
  }
  companyCache = { key, img }
  return img
}

async function build(s: SettingsRow, src: (png: Buffer) => string) {
  const brand = brandOf(s.emailBrand)
  const co = await companyLogo(s)
  const clockd: Logo = { src: src(CLOCKD), width: 36, height: 36, round: true }
  const company: Logo | null = co ? { src: src(co.png), width: co.width, height: co.height, round: false } : null
  const look = lookOf(brand, { name: s.companyName.trim(), color: s.brandColor || "#2f86e6" }, { clockd, company })
  const png = look.logo && look.header !== "name" ? (look.logo === clockd ? CLOCKD : co!.png) : null
  return { brand, look, png }
}

/** For sending: the look (logo as cid:brand-logo), the image to attach, and who the email is from. */
export async function sendLook(s: SettingsRow) {
  const { brand, look, png } = await build(s, () => `cid:${CID}`)
  return {
    look,
    fromName: brand.fromName || look.name,
    inline: png ? { filename: "logo.png", content: png, contentType: "image/png", cid: CID } : null,
    values: commonValues(look, s.companyName.trim()),
  }
}

/** For previews in the browser: both header images as data URLs. */
export async function previewLogos(s: SettingsRow) {
  const co = await companyLogo(s)
  const url = (b: Buffer) => `data:image/png;base64,${b.toString("base64")}`
  return {
    clockd: { src: url(CLOCKD), width: 36, height: 36, round: true } satisfies Logo,
    company: co ? ({ src: url(co.png), width: co.width, height: co.height, round: false } satisfies Logo) : null,
  }
}

/** A template's current text (saved edits over the built-in). */
export const templateText = (s: SettingsRow, key: TemplateKey) => {
  const t = textOf(key, templatesOf(s.emailTemplates))
  // the payroll subject has always lived in its own column; it stays the source of truth
  if (key === "timesheet" && s.emailSubject.trim()) t.subject = s.emailSubject
  return t
}

export type SendLook = Awaited<ReturnType<typeof sendLook>>
export type { Look }

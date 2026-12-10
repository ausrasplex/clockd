import "server-only"
import { computePeriod } from "@/lib/hours"
import { rulesOf, type SettingsRow } from "@/lib/settings"
import { dayIns } from "@/lib/timesheets"
import { sampleSheet } from "@/lib/pdf/sample"
import { buildModel } from "@/lib/pdf/model"
import { subjectLine } from "@/lib/subject"
import { renderEmail } from "@/lib/email-html"
import { renderClaimEmail } from "@/lib/claim-send"
import type { FullClaim } from "@/lib/claim-data"
import { previewLogos } from "@/lib/email-brand"
import { commonValues, lookOf, noticeEmail, type Look } from "@/lib/email-layout"
import { brandOf, fillBody, fillLine, templateDef, type TemplateKey, type TemplateText } from "@/lib/email-templates"
import { appUrl } from "@/lib/mail"

// Sample emails for the template editor's preview and its Send Test: made-up people, hours and receipts, so it works
// before anything has been sent.

/** The made-up timesheet and the placeholders it fills (the same ones PDF layouts and the subject use). */
export function sampleTimesheet(s: SettingsRow) {
  const sheet = sampleSheet(s)
  const t = computePeriod(sheet.mode, dayIns(sheet), rulesOf(s, sheet.periodDays), sheet.breaks)
  return { sheet, t, values: buildModel(sheet, t, s).values }
}

const D = (iso: string) => new Date(`${iso}T00:00:00Z`)

function sampleClaim(): FullClaim {
  const r = (i: number, date: string, store: string, total: number, gst: number, category: string, paidWith: "CASH" | "PERSONAL_CARD" | "BUSINESS_CARD", jobLabel: string) => ({
    id: `sample-r${i}`,
    claimId: "sample",
    date: D(date),
    store,
    totalCents: total,
    gstCents: gst,
    abn: "",
    category,
    paidWith,
    cardId: null,
    card: paidWith === "BUSINESS_CARD" ? { name: "Fuel card", last4: "4417" } : null,
    jobId: null,
    jobLabel,
    note: "",
    file: "",
    mime: "image/jpeg",
    size: 420_000,
    createdAt: D(date),
  })
  const receipts = [
    r(1, "2026-12-02", "Bunnings Warehouse", 8650, 786, "Materials", "PERSONAL_CARD", "J-2214 · 18 Collins St fit-out"),
    r(2, "2026-12-04", "Wilson Parking", 2400, 218, "Parking", "CASH", "J-2231 · Docklands switchroom"),
    r(3, "2026-12-09", "Ampol Southbank", 8750, 795, "Fuel", "BUSINESS_CARD", ""),
  ]
  return {
    id: "sample7f3a2b",
    userId: "sample",
    user: { id: "sample", name: "Sam Taylor", email: "sam@example.com" },
    status: "SENT",
    receipts,
    totalCents: 19800,
    owedCents: 11050,
    cardCents: 8750,
    gstCents: 1799,
    sentAt: new Date(),
    sentBackAt: null,
    sentBackWhy: null,
    paidAt: null,
    paidCents: null,
    paidRef: null,
    linkToken: "sample",
    linkExpires: new Date(Date.now() + 30 * 864e5),
    emailStatus: null,
    emailError: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as FullClaim
}

/** One template rendered with sample data in this look. */
export function renderSample(s: SettingsRow, key: TemplateKey, text: TemplateText, b: { look: Look; values: Record<string, string> }) {
  if (key === "timesheet") {
    const { sheet, t, values: v } = sampleTimesheet(s)
    const values = { ...b.values, ...v }
    return renderEmail(sheet, t, { kind: "sent" }, {
      appUrl: appUrl(),
      files: s.attachPdf || s.attachCsv ? [s.attachPdf ? "Sam-Taylor-sample.pdf" : "", s.attachCsv ? "Sam-Taylor-sample.csv" : ""].filter(Boolean) : [],
      split: s.otSplit,
      subject: subjectLine(text.subject ?? "", values),
      look: b.look,
      message: fillBody(text.body ?? "", values),
      buttonLabel: fillLine(text.button ?? "", values),
      values,
    })
  }
  if (key === "claim") {
    const c = sampleClaim()
    return renderClaimEmail(c, b, text, { link: `${appUrl()}/receipts`, fits: true, fileBytes: 1_260_000, files: ["Sam-Taylor-claim.pdf", "Sam-Taylor-claim.csv", "01-Bunnings-Warehouse.jpg"], kind: "sent", until: c.linkExpires!, company: s.companyName.trim() })
  }
  const def = templateDef(key)
  const href = key === "test" ? undefined : appUrl()
  return noticeEmail(b.look, text, { ...b.values, ...def.sample }, { href })
}

/** The editor's preview: any brand (saved or not), logos inline as data URLs. */
export async function previewEmail(s: SettingsRow, key: TemplateKey, text: TemplateText, brand: unknown) {
  const look = lookOf(brandOf(brand), { name: s.companyName.trim(), color: s.brandColor || "#2f86e6" }, await previewLogos(s))
  const m = renderSample(s, key, text, { look, values: commonValues(look, s.companyName.trim()) })
  return { subject: m.subject, html: m.html }
}

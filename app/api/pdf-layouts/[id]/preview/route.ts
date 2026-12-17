import { db } from "@/lib/db"
import { apiCan } from "@/lib/admin-api"
import { pdfOf } from "@/lib/pdf"
import { sampleSheet } from "@/lib/pdf/sample"
import { getSettings, rulesOf } from "@/lib/settings"
import { computePeriod } from "@/lib/hours"
import { dayIns, loadSheet, totalsOf } from "@/lib/timesheets"

/**
 * Admins: a layout drawn as a PDF, to try it out. With ?sheet=<id>, a real timesheet; otherwise the newest sent one,
 * or (with ?sample=1, or when none has been sent) a made-up one.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/pdf-layouts/[id]/preview">) {
  if (!(await apiCan("layouts"))) return new Response("Not allowed", { status: 403 })
  const { id } = await ctx.params
  if (!(await db.pdfLayout.findUnique({ where: { id }, select: { id: true } }))) return new Response("Not found", { status: 404 })
  const url = new URL(req.url)
  const s = await getSettings()
  const sheetId = url.searchParams.get("sheet") ?? (url.searchParams.has("sample") ? null : (await db.timesheet.findFirst({ where: { status: "SENT" }, orderBy: { sentAt: "desc" }, select: { id: true } }))?.id)
  const real = sheetId ? await loadSheet(sheetId) : null
  const sheet = real ?? sampleSheet(s)
  const t = real ? await totalsOf(real) : computePeriod(sheet.mode, dayIns(sheet), rulesOf(s, sheet.periodDays), sheet.breaks)
  const pdf = await pdfOf(sheet, t, real ? undefined : { tone: "draft", text: "SAMPLE · made-up hours, to try this layout." }, id)
  return new Response(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": 'inline; filename="layout-preview.pdf"', "cache-control": "no-store" } })
}

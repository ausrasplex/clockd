import "server-only"
import type { WeekResult } from "@/lib/hours"
import type { Sheet } from "@/lib/timesheets"
import { getSettings } from "@/lib/settings"
import { builtInSpec, layoutFor } from "@/lib/pdf/layouts"
import { buildModel } from "@/lib/pdf/model"
import { renderLayout, type Banner } from "@/lib/pdf/render"

// The timesheet as a PDF, drawn with the layout picked in Settings (or the one asked for, for previews).
// Layouts: lib/pdf/spec.ts (the format), lib/pdf/builtins.ts (the ones Clock'd comes with), docs/pdf-layouts.md.

export async function pdfOf(sheet: Sheet, t: WeekResult, banner?: Banner, layoutId?: string | null) {
  const s = await getSettings()
  const { spec } = await layoutFor(layoutId)
  const m = buildModel(sheet, t, s)
  // "Add an Hours by Job page", unless the layout already shows hours by job
  const jobs = s.pdfJobsPage && !spec.blocks.some((b) => b.type === "jobSummary") ? builtInSpec("jobs") : null
  return renderLayout(spec, m, banner, jobs ? [jobs] : [])
}

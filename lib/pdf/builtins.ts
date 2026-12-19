// The layouts Clock'd comes with. Each is plain layout JSON (lib/pdf/spec.ts), the same as an imported one:
// they're copied into the database on first use, then can be copied, exported or deleted like any other.

import type { LayoutInput } from "./spec"

type Input = Omit<LayoutInput, "format" | "version">
const L = (x: Input): LayoutInput => ({ format: "clockd-pdf-layout", version: 1, ...x })

export const BUILT_INS: Record<string, LayoutInput> = {
  soft: L({
    name: "Soft",
    description: "Clock'd's look: a summary card with three tiles (and Leave when there's any), a row per job, then the totals.",
    page: { size: "A4", orientation: "portrait", margin: 36, font: "jakarta", fontSize: 9.5, gap: 14 },
    blocks: [
      { type: "text", text: "Clock'd", size: 11, weight: "heavy" },
      {
        type: "card",
        background: "hero",
        color: "white",
        eyebrow: "Timesheet · {period} ending {periodEnd}",
        eyebrowColor: "lilac",
        title: "{name}",
        subtitle: "{email} · sent {sent}",
        tiles: [
          { label: "Total hours", value: "{total}", background: "lilac" },
          { label: "Days worked", value: "{days}", background: "peach" },
          { label: "Overtime", value: "{overtime}", caption: "{overtimeDetail}", background: "lime" },
        ],
        leave: "types",
        radius: 14,
      },
      {
        type: "table",
        rows: "entry",
        header: "plain",
        columns: [
          { field: "day", label: "Day", width: 52, bold: true },
          { field: "job", label: "Job / site", width: "flex" },
          { field: "time", label: "Time", width: 84 },
          { field: "break", label: "Break", width: 48 },
          { field: "hours", label: "Hours", width: 44, align: "right", bold: true },
        ],
        totalRow: true,
        totalLabel: "{Period} total",
      },
      { type: "addons", label: "Add-ons: " },
      { type: "totals", title: "Totals", days: true, weeks: true, summary: true },
      { type: "footer", left: "Made by Clock'd", right: "{page} of {pages}" },
    ],
  }),

  compact: L({
    name: "Soft compact",
    description: "The Soft look without the banner: one header line and tight rows. A fortnight fits on a page.",
    page: { size: "A4", orientation: "portrait", margin: 32, font: "jakarta", fontSize: 8.5, gap: 10 },
    blocks: [
      {
        type: "headline",
        left: [
          { text: "Timesheet · {period} ending {periodEndDay} {periodEnd}", size: 7.5, weight: "bold", color: "muted", uppercase: true, letterSpacing: 0.6 },
          { text: "{name}", size: 16, weight: "heavy" },
          { text: "{email} · sent {sent}", size: 8, color: "muted" },
        ],
        stats: [
          { label: "Total", value: "{total}", background: "#efebfe" },
          { label: "Normal", value: "{normal}", background: "#f4f4f7" },
          { label: "Overtime", value: "{overtime}", background: "#f8fdd6" },
        ],
        leave: "total",
        rule: true,
      },
      {
        type: "table",
        rows: "entry",
        header: "plain",
        columns: [
          { field: "day", label: "Day", width: 44, bold: true },
          { field: "job", label: "Job / site", width: "flex" },
          { field: "time", label: "Time", width: 76 },
          { field: "break", label: "Break", width: 36 },
          { field: "hours", label: "Hours", width: 38, align: "right", bold: true },
          { field: "overtime", label: "OT", width: 34, align: "right" },
        ],
        totalRow: true,
        totalLabel: "{Period} total",
      },
      { type: "addons", label: "Add-ons: " },
      { type: "totals", title: "Totals", days: true, weeks: true, summary: true },
      { type: "footer", left: "Clock'd · {name} · {range}", right: "{page} of {pages}" },
    ],
  }),

  form: L({
    name: "Classic form",
    description: "Like a paper timesheet book: logo (or company name), big title, name and period boxes, a row per day with Normal / 1.5 / 2.",
    page: { size: "A4", orientation: "portrait", margin: 34, font: "helvetica", fontSize: 9.5, gap: 16, colors: { ink: "#2b2b2b", muted: "#555555", line: "#555555" } },
    blocks: [
      {
        type: "masthead",
        left: [{ text: "{company}", size: 22, weight: "heavy", color: "brand", when: "noLogo" }],
        right: [
          { text: "{periodly}", size: 26, weight: "heavy", color: "brand" },
          { text: "TIMESHEET", size: 26, weight: "heavy" },
          { text: "{ref}", size: 8, color: "muted" },
        ],
        logo: "left",
        logoHeight: 44,
      },
      {
        type: "fields",
        fields: [
          { label: "NAME:", value: "{name}", flex: 2 },
          { label: "{PERIOD} ENDING", value: "{periodEnd}", flex: 1 },
        ],
        boxBackground: "#e6e6e6",
        labelSize: 9,
        valueSize: 13,
      },
      {
        type: "table",
        rows: "day",
        header: "band",
        grid: true,
        emptyDays: true,
        weekHeadings: true,
        minRowHeight: 56,
        columns: [
          { field: "weekday", label: "", width: 86 },
          { field: "description", label: "JOB DESCRIPTION", width: "flex" },
          { field: "normal", label: "NORMAL", width: 50, align: "center", group: "HOURS", bold: true },
          { field: "overtime", label: "", width: 40, align: "center", group: "HOURS", bold: true },
        ],
        totalRow: true,
        totalLabel: "TOTAL HOURS · {total}",
      },
      { type: "spacer", height: "fill" },
      { type: "signatures", labels: ["EMPLOYEE SIGNATURE", "SUPERVISOR SIGNATURE", "DATE"] },
    ],
  }),

  ledger: L({
    name: "Payroll ledger",
    description: "Landscape, one row per day with start, finish, break, normal, overtime, jobs and allowances; sign-off lines.",
    page: { size: "A4", orientation: "landscape", margin: 30, font: "helvetica", fontSize: 8.5, gap: 12, colors: { ink: "#111111", muted: "#666666", line: "#cccccc" } },
    blocks: [
      {
        type: "masthead",
        left: [
          { text: "{company}", size: 7.5, weight: "bold", color: "muted", uppercase: true, letterSpacing: 0.8 },
          { text: "Timesheet: payroll summary", size: 16, weight: "heavy" },
        ],
        right: [
          { text: "{name} · {email}", size: 9, weight: "bold" },
          { text: "{Period} {range} (ending {periodEnd})", size: 9 },
          { text: "Sent {sent}", size: 8, color: "muted" },
        ],
        logo: "none",
      },
      {
        type: "table",
        rows: "day",
        header: "dark",
        grid: false,
        emptyDays: true,
        zebra: "#f6f6f6",
        columns: [
          { field: "day", label: "Date", width: 58, bold: true },
          { field: "start", label: "Start", width: 44 },
          { field: "finish", label: "Finish", width: 44 },
          { field: "break", label: "Break", width: 40 },
          { field: "hours", label: "Hours", width: 46, align: "right", bold: true },
          { field: "normal", label: "Normal", width: 46, align: "right" },
          { field: "overtime", label: "OT", width: 38, align: "right" },
          { field: "jobHours", label: "Jobs", width: "flex" },
          { field: "addons", label: "Allowances", width: 90 },
        ],
        totalRow: true,
        totalLabel: "Total · {days} days · {jobs} jobs",
      },
      { type: "spacer", height: "fill" },
      { type: "signatures", labels: ["Employee signature", "Approved by", "Date"] },
      { type: "footer", left: "Made by Clock'd · {ref}", right: "{page} of {pages}" },
    ],
  }),

  jobs: L({
    name: "Hours by job",
    description: "Hours per job: a card for each job and a job × day grid. For billing each job up the chain.",
    page: { size: "A4", orientation: "portrait", margin: 36, font: "jakarta", fontSize: 9, gap: 14 },
    blocks: [
      {
        type: "headline",
        left: [
          { text: "Hours by job · {period} ending {periodEndDay} {periodEnd}", size: 7.5, weight: "bold", color: "muted", uppercase: true, letterSpacing: 0.6 },
          { text: "{name}", size: 16, weight: "heavy" },
        ],
        stats: [{ label: "Total", value: "{total}", background: "#efebfe" }],
        rule: true,
      },
      { type: "jobSummary", cards: true, matrix: true },
      { type: "text", text: "A day's break comes off its first job.", size: 8, color: "muted" },
      { type: "footer", left: "Clock'd · {name}", right: "{page} of {pages}" },
    ],
  }),
}

export const BUILT_IN_ORDER = ["soft", "compact", "form", "ledger", "jobs"]

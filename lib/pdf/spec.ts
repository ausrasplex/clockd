// The PDF layout format: a JSON description of a page, made of blocks. Clock'd draws every timesheet PDF from one.
// It's plain data (never code), so layouts can be imported safely, exported, shared, and written by an AI.
// docs/pdf-layouts.md explains it with examples; this file is the exact rule (checked on import and on save).

import { z } from "zod"

export const LAYOUT_FORMAT = "clockd-pdf-layout"
export const LAYOUT_VERSION = 1

/** A colour: #rgb or #rrggbb, or a name from the theme (brand is the company colour set in Settings). */
export const COLOR_NAMES = ["brand", "ink", "muted", "line", "paper", "hero", "lilac", "peach", "lime", "white", "black"] as const
const color = z
  .string()
  .regex(/^(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|brand|ink|muted|line|paper|hero|lilac|peach|lime|white|black)$/, "a colour like #2f86e6, or brand, ink, muted, line, paper, hero, lilac, peach, lime, white or black")

/** Text can use {placeholders}: see PLACEHOLDERS. */
const text = z.string().max(300)
const weight = z.enum(["normal", "bold", "heavy"])

/** One line of styled text. */
const line = z
  .object({
    text,
    size: z.number().min(5).max(48).optional(),
    weight: weight.optional(),
    color: color.optional(),
    letterSpacing: z.number().min(-2).max(10).optional(),
    uppercase: z.boolean().optional(),
    when: z.enum(["logo", "noLogo"]).optional(), // only show this line when a company logo is (or isn't) uploaded
  })
  .strict()

const stat = z.object({ label: text, value: text, caption: text.optional(), background: color.optional(), color: color.optional() }).strict()

/** Fields a table column can show. */
export const COLUMN_FIELDS = [
  "day", // Mon 30
  "weekday", // MONDAY (with its date under it, in "day" rows)
  "date", // 30 Nov
  "job", // the job (entry rows), or every job that day (day rows)
  "description", // day rows: each job with its times, the break and add-ons, one per line
  "jobHours", // day rows: J-2214 3.0 · J-2231 3.0
  "start",
  "finish",
  "time", // 7:00 – 15:30
  "break",
  "hours", // the row's hours (entry rows: the job; day rows: the day after the break)
  "normal",
  "overtime", // one column, or two (1.5× and 2×) when overtime is split
  "ot15",
  "ot2",
  "addons",
  "notes",
] as const

const column = z
  .object({
    field: z.enum(COLUMN_FIELDS),
    label: text.optional(), // default: a sensible label for the field
    width: z.union([z.number().min(16).max(600), z.literal("flex")]).optional(), // points, or share the rest
    align: z.enum(["left", "center", "right"]).optional(),
    group: text.optional(), // columns next to each other with the same group get one heading above them (e.g. HOURS)
    bold: z.boolean().optional(),
  })
  .strict()

/** Leave in a card's tiles or a headline's chips: none, one Leave box, or the kinds of leave. Only when there's leave. */
const leaveTiles = z.enum(["off", "total", "types"]).default("off")

const block = z.discriminatedUnion("type", [
  /** Lines of text on the left and right (a company name, a big title). The company logo can sit on either side. */
  z
    .object({
      type: z.literal("masthead"),
      left: z.array(line).max(6).default([]),
      right: z.array(line).max(6).default([]),
      logo: z.enum(["left", "right", "none"]).default("none"),
      logoHeight: z.number().min(12).max(120).default(40),
      rule: z.boolean().default(false), // a line under it
    })
    .strict(),
  /** The Soft summary card: a coloured card with an eyebrow, a title and a line, then up to four tiles. */
  z
    .object({
      type: z.literal("card"),
      background: color.default("hero"),
      color: color.default("white"),
      eyebrow: text.optional(),
      eyebrowColor: color.default("lilac"),
      title: text.optional(),
      subtitle: text.optional(),
      tiles: z.array(stat).max(4).default([]),
      leave: leaveTiles, // "total": a Leave tile; "types": the same, with the kinds of leave under it (Annual 7.6 · Sick 3.8)
      radius: z.number().min(0).max(30).default(14),
    })
    .strict(),
  /** A compact header: text on the left, small stat chips on the right, and a line under it. */
  z
    .object({
      type: z.literal("headline"),
      left: z.array(line).max(4).default([]),
      stats: z.array(stat).max(5).default([]),
      leave: leaveTiles, // "total": a Leave chip; "types": a Leave group with a chip per kind of leave
      rule: z.boolean().default(true),
    })
    .strict(),
  /** Labelled boxes in a row, like NAME and WEEK ENDING on a paper timesheet. */
  z
    .object({
      type: z.literal("fields"),
      fields: z.array(z.object({ label: text, value: text, flex: z.number().min(0.2).max(10).default(1) }).strict()).min(1).max(6),
      boxBackground: color.default("#e6e6e6"),
      labelSize: z.number().min(5).max(20).default(9),
      valueSize: z.number().min(6).max(28).default(13),
    })
    .strict(),
  /** The hours table. One row per job ("entry") or per day ("day"). */
  z
    .object({
      type: z.literal("table"),
      rows: z.enum(["entry", "day"]).default("entry"),
      columns: z.array(column).min(1).max(14),
      header: z.enum(["plain", "band", "dark"]).default("plain"), // plain: muted text over a line; band: brand-coloured; dark: ink
      grid: z.boolean().default(false), // borders round every cell
      emptyDays: z.boolean().default(false), // show days with no hours
      weekHeadings: z.boolean().default(true), // "Week 1 · 30 Nov – 6 Dec" on fortnights
      totalRow: z.boolean().default(true),
      totalLabel: text.default("{Period} total"),
      minRowHeight: z.number().min(0).max(200).default(0),
      fontSize: z.number().min(5).max(16).optional(),
      zebra: color.optional(),
    })
    .strict(),
  /**
   * The hours to be paid, grouped: Worked (normal, overtime), Leave (each kind), Public holidays (each one), then the
   * total. Groups with nothing in them are left out. Optional Days column, and a column per week on fortnights.
   */
  z
    .object({
      type: z.literal("totals"),
      title: text.default("Totals"),
      days: z.boolean().default(true),
      weeks: z.boolean().default(true),
      summary: z.boolean().default(true), // the line under it: Normal 38.9 (worked 27.5 + leave 11.4) · Overtime 0.5
    })
    .strict(),
  /** Hours per job: cards with each job's total, and/or a job × day grid. */
  z.object({ type: z.literal("jobSummary"), cards: z.boolean().default(true), matrix: z.boolean().default(true), title: text.optional() }).strict(),
  /** Signature lines (hidden when Settings turns signatures off). */
  z.object({ type: z.literal("signatures"), labels: z.array(text).min(1).max(4).default(["Employee signature", "Supervisor signature", "Date"]) }).strict(),
  /** The week's add-ons (travel, meal allowance, sick / leave) on one line. Hidden when there are none or notes are off. */
  z.object({ type: z.literal("addons"), label: text.default("Add-ons: ") }).strict(),
  /** Any text. */
  z.object({ type: z.literal("text"), text, size: z.number().min(5).max(48).optional(), weight: weight.optional(), color: color.optional(), align: z.enum(["left", "center", "right"]).optional() }).strict(),
  /** Space: a height in points, or "fill" to push everything after it to the bottom of the page. */
  z.object({ type: z.literal("spacer"), height: z.union([z.number().min(0).max(400), z.literal("fill")]).default(12) }).strict(),
  /** A thin line across the page. */
  z.object({ type: z.literal("rule"), color: color.optional(), thickness: z.number().min(0.25).max(6).default(0.75) }).strict(),
  /** Text pinned to the bottom of every page; {page} and {pages} count pages. */
  z.object({ type: z.literal("footer"), left: text.default(""), right: text.default("{page} of {pages}") }).strict(),
])

export const layoutSpec = z
  .object({
    format: z.literal(LAYOUT_FORMAT),
    version: z.literal(LAYOUT_VERSION),
    name: z.string().min(1).max(60),
    description: z.string().max(200).default(""),
    page: z
      .object({
        size: z.enum(["A4", "LETTER"]).default("A4"),
        orientation: z.enum(["portrait", "landscape"]).default("portrait"),
        margin: z.number().min(12).max(90).default(36),
        font: z.enum(["jakarta", "helvetica", "times", "courier"]).default("jakarta"),
        fontSize: z.number().min(6).max(14).default(9.5),
        gap: z.number().min(0).max(40).default(14), // space between blocks
        colors: z.object({ ink: color.optional(), muted: color.optional(), line: color.optional(), paper: color.optional() }).strict().optional(), // override the theme
      })
      .strict()
      .default({ size: "A4", orientation: "portrait", margin: 36, font: "jakarta", fontSize: 9.5, gap: 14 }),
    blocks: z.array(block).min(1).max(30),
  })
  .strict()

export type LayoutSpec = z.infer<typeof layoutSpec>
/** A layout as written (anything with a default can be left out). */
export type LayoutInput = z.input<typeof layoutSpec>
export type Block = LayoutSpec["blocks"][number]
export type Column = z.infer<typeof column>
export type Line = z.infer<typeof line>
export type Stat = z.infer<typeof stat>

/** Every {placeholder} text can use, with an example. */
export const PLACEHOLDERS: Record<string, string> = {
  name: "Sam Taylor",
  firstName: "Sam",
  email: "sam@example.com",
  company: "the company name from Settings",
  period: "week (or fortnight)",
  Period: "Week (or Fortnight)",
  PERIOD: "WEEK (or FORTNIGHT)",
  periodly: "WEEKLY (or FORTNIGHTLY)",
  range: "30 Nov – 6 Dec",
  periodStart: "30 Nov 2026",
  periodEnd: "6 Dec 2026",
  periodEndDay: "Sun",
  ending: "w/e 6 Dec 2026 (or: fortnight ending 13 Dec 2026)",
  leave: "7.6 (paid leave hours, already in {total})",
  sent: "Wed 2 Dec, 3:51 pm (or: not sent yet)",
  amended: "Thu 3 Dec, 9:12 am (or empty)",
  total: "40.0h (hours to be paid: worked, public holidays and paid leave)",
  worked: "32.4h (worked hours only)",
  normal: "39.5h",
  overtime: "0.5h",
  ot15: "0.5h",
  ot2: "0.0h",
  overtimeDetail: "1.5× 0.5 · 2× 0.0 when overtime is split, else Tue 0.5",
  days: "5",
  jobs: "3",
  ref: "CK-1A2B3C (a short reference for the timesheet)",
  page: "1 (footer only)",
  pages: "2 (footer only)",
}

/** Checks a layout: the layout, or a list of plain-words problems. */
export function checkLayout(input: unknown): { ok: true; spec: LayoutSpec } | { ok: false; problems: string[] } {
  const r = layoutSpec.safeParse(input)
  if (r.success) return { ok: true, spec: r.data }
  return {
    ok: false,
    problems: r.error.issues.slice(0, 12).map((i) => `${i.path.length ? i.path.join(".") : "layout"}: ${i.message}`),
  }
}

/** The format as JSON Schema, for an AI or an editor to check against. */
export function layoutJsonSchema() {
  return z.toJSONSchema(layoutSpec, { io: "input" })
}

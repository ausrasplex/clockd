import "server-only"
import path from "node:path"
import React from "react"
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer"
import type { Style } from "@react-pdf/stylesheet"
import { dayShort, showBreak } from "@/lib/hours"
import type { Block, Column, LayoutSpec, Line, Stat } from "./spec"
import { fill, fmtHours, fmtTime, notWorked, rundownFor, weekdayName, type DayVM, type Model } from "./model"

// Draws a layout (lib/pdf/spec.ts) for a timesheet (lib/pdf/model.ts). Each block type has one function below;
// a new block type means a new entry in spec.ts and a function here.

const FONT_DIR = path.join(process.cwd(), "node_modules/@fontsource/plus-jakarta-sans/files")
Font.register({
  family: "Jakarta",
  fonts: [500, 700, 800].map((w) => ({ src: path.join(FONT_DIR, `plus-jakarta-sans-latin-${w}-normal.woff`), fontWeight: w })),
})
Font.registerHyphenationCallback((word) => [word])

const THEME = { ink: "#1f1c3b", muted: "#6b6985", line: "#e3e2ec", paper: "#ffffff", hero: "#2b2849", lilac: "#b8a5fa", peach: "#fddcb4", lime: "#e8fb4f", white: "#ffffff", black: "#000000" }
const FAMILY = { jakarta: "Jakarta", helvetica: "Helvetica", times: "Times-Roman", courier: "Courier" } as const

export type Banner = { tone: "amended" | "ignore" | "draft"; text: string }

type Ctx = { m: Model; spec: LayoutSpec; color: (c?: string) => string | undefined; weight: (w?: "normal" | "bold" | "heavy") => Style; fs: number }

/** The PDF for a timesheet, drawn with a layout. extraPages: more layouts drawn after it (e.g. Hours by Job). */
export async function renderLayout(spec: LayoutSpec, m: Model, banner?: Banner, extraPages: LayoutSpec[] = []) {
  return renderToBuffer(
    <Document title={`Timesheet ${m.values.name} ${m.values.period} ending ${m.values.periodEnd}`} author="Clock'd">
      <LayoutPage spec={spec} m={m} banner={banner} />
      {extraPages.map((x, i) => (
        <LayoutPage key={i} spec={x} m={m} />
      ))}
    </Document>
  )
}

function LayoutPage({ spec, m, banner }: { spec: LayoutSpec; m: Model; banner?: Banner }) {
  const theme = { ...THEME, ...spec.page.colors, brand: m.brand } as Record<string, string>
  const color = (c?: string) => (c ? (theme[c] ?? c) : undefined)
  const family = FAMILY[spec.page.font]
  const weight = (w?: "normal" | "bold" | "heavy"): Style =>
    spec.page.font === "jakarta" ? { fontWeight: w === "heavy" ? 800 : w === "bold" ? 700 : 500 } : { fontWeight: w && w !== "normal" ? "bold" : "normal" }
  const ctx: Ctx = { m, spec, color, weight, fs: spec.page.fontSize }
  const footer = spec.blocks.find((b) => b.type === "footer")
  return (
    <Page
      size={spec.page.size}
      orientation={spec.page.orientation}
      style={{
        fontFamily: family,
        fontSize: spec.page.fontSize,
        color: color("ink"),
        backgroundColor: color("paper"),
        padding: spec.page.margin,
        paddingBottom: spec.page.margin + (footer ? 18 : 0),
        flexDirection: "column",
        ...weight("normal"),
      }}
    >
      {banner ? (
        <Text style={{ backgroundColor: banner.tone === "amended" ? "#fddcb4" : banner.tone === "draft" ? "#e6e0fd" : "#fbe3e2", color: "#1f1c3b", borderRadius: 6, padding: 8, marginBottom: spec.page.gap, fontSize: 8.5 }}>
          {banner.text}
        </Text>
      ) : null}
      {spec.blocks.map((b, i) => (
        <BlockView key={i} b={b} ctx={ctx} last={i === spec.blocks.length - 1} />
      ))}
    </Page>
  )
}

function BlockView({ b, ctx, last }: { b: Block; ctx: Ctx; last: boolean }) {
  const gap = last ? 0 : ctx.spec.page.gap
  switch (b.type) {
    case "masthead":
      return <Masthead b={b} ctx={ctx} gap={gap} />
    case "card":
      return <Card b={b} ctx={ctx} gap={gap} />
    case "headline":
      return <Headline b={b} ctx={ctx} gap={gap} />
    case "fields":
      return <Fields b={b} ctx={ctx} gap={gap} />
    case "table":
      return <Table b={b} ctx={ctx} gap={gap} />
    case "jobSummary":
      return <JobSummary b={b} ctx={ctx} gap={gap} />
    case "totals":
      return <Totals b={b} ctx={ctx} gap={gap} />
    case "signatures":
      return ctx.m.signatures ? <Signatures b={b} ctx={ctx} gap={gap} /> : null
    case "addons": {
      const all = ctx.m.days.flatMap((d) => d.addons.map((a) => `${a} (${dayShort(d.date)})`))
      if (!all.length || !ctx.m.showNotes) return null
      return (
        <Text style={{ marginBottom: gap }}>
          <Text style={ctx.weight("bold")}>{fill(b.label, ctx.m.values)}</Text>
          {all.join(", ")}
        </Text>
      )
    }
    case "text":
      return <Text style={{ marginBottom: gap, fontSize: b.size, color: ctx.color(b.color), textAlign: b.align, ...ctx.weight(b.weight) }}>{fill(b.text, ctx.m.values)}</Text>
    case "spacer":
      return b.height === "fill" ? <View style={{ flexGrow: 1 }} /> : <View style={{ height: b.height }} />
    case "rule":
      return <View style={{ borderBottomWidth: b.thickness, borderBottomColor: ctx.color(b.color ?? "line"), marginBottom: gap }} />
    case "footer":
      return (
        <View fixed style={{ position: "absolute", bottom: Math.max(12, ctx.spec.page.margin / 2), left: ctx.spec.page.margin, right: ctx.spec.page.margin, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: ctx.color("muted") }}>
          <Text render={({ pageNumber, totalPages }) => fill(b.left, { ...ctx.m.values, page: String(pageNumber), pages: String(totalPages) })} />
          <Text render={({ pageNumber, totalPages }) => fill(b.right, { ...ctx.m.values, page: String(pageNumber), pages: String(totalPages) })} />
        </View>
      )
  }
}

// ---------- blocks ----------

function LineText({ l, ctx, align }: { l: Line; ctx: Ctx; align?: "left" | "right" }) {
  if ((l.when === "logo" && !ctx.m.logo) || (l.when === "noLogo" && ctx.m.logo)) return null
  const t = fill(l.text, ctx.m.values)
  if (!t.trim()) return null
  return (
    <Text style={{ fontSize: l.size, color: ctx.color(l.color), letterSpacing: l.letterSpacing, textAlign: align, lineHeight: 1.1, ...ctx.weight(l.weight) }}>
      {l.uppercase ? t.toUpperCase() : t}
    </Text>
  )
}

function Logo({ ctx, height }: { ctx: Ctx; height: number }) {
  if (!ctx.m.logo) return null
  // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image takes no alt
  return <Image src={ctx.m.logo} style={{ height, objectFit: "contain", objectPosition: "left", alignSelf: "flex-start", marginBottom: 4 }} />
}

function Masthead({ b, ctx, gap }: { b: Extract<Block, { type: "masthead" }>; ctx: Ctx; gap: number }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: gap, paddingBottom: b.rule ? 8 : 0, borderBottomWidth: b.rule ? 1 : 0, borderBottomColor: ctx.color("ink") }}>
      <View style={{ flexDirection: "column", maxWidth: "60%" }}>
        {b.logo === "left" ? <Logo ctx={ctx} height={b.logoHeight} /> : null}
        {b.left.map((l, i) => (
          <LineText key={i} l={l} ctx={ctx} />
        ))}
      </View>
      <View style={{ flexDirection: "column", alignItems: "flex-end" }}>
        {b.logo === "right" ? <Logo ctx={ctx} height={b.logoHeight} /> : null}
        {b.right.map((l, i) => (
          <LineText key={i} l={l} ctx={ctx} align="right" />
        ))}
      </View>
    </View>
  )
}

function StatBox({ s, ctx, big }: { s: Stat; ctx: Ctx; big: boolean }) {
  return (
    <View style={{ flex: big ? 1 : undefined, backgroundColor: ctx.color(s.background ?? "line"), color: ctx.color(s.color ?? "ink"), borderRadius: big ? 10 : 6, padding: big ? 9 : 6, alignItems: big ? "flex-start" : "flex-end" }}>
      <Text style={{ fontSize: big ? 8 : 7, ...ctx.weight("bold") }}>{fill(s.label, ctx.m.values)}</Text>
      <Text style={{ fontSize: big ? 16 : 12, marginTop: 2, ...ctx.weight("heavy") }}>{fill(s.value, ctx.m.values)}</Text>
      {s.caption ? <Text style={{ fontSize: 7, marginTop: 1 }}>{fill(s.caption, ctx.m.values)}</Text> : null}
    </View>
  )
}

const LEAVE_SOFT = "#fff0dc"
const LEAVE_INK = "#7a4a12"
/** Leave tiles only show on a timesheet with leave. */
const leaveOn = (mode: "off" | "total" | "types", ctx: Ctx) => mode !== "off" && ctx.m.leaveTypes.length > 0
/** "Annual Leave" → "Annual" in a small chip. */
const shortLeave = (name: string) => name.replace(/\s+leave$/i, "") || name
const leaveCaption = (ctx: Ctx) => ctx.m.leaveTypes.map((t) => `${shortLeave(t.name)} ${fmtHours(t.min)}`).join(" · ")

function Card({ b, ctx, gap }: { b: Extract<Block, { type: "card" }>; ctx: Ctx; gap: number }) {
  return (
    <View style={{ backgroundColor: ctx.color(b.background), color: ctx.color(b.color), borderRadius: b.radius, padding: 16, marginBottom: gap }}>
      {b.eyebrow ? <Text style={{ fontSize: 8, color: ctx.color(b.eyebrowColor), letterSpacing: 0.8, ...ctx.weight("bold") }}>{fill(b.eyebrow, ctx.m.values).toUpperCase()}</Text> : null}
      {b.title ? <Text style={{ fontSize: 20, marginTop: 4, ...ctx.weight("heavy") }}>{fill(b.title, ctx.m.values)}</Text> : null}
      {b.subtitle ? <Text style={{ fontSize: 8.5, marginTop: 3, opacity: 0.8 }}>{fill(b.subtitle, ctx.m.values)}</Text> : null}
      {b.tiles.length || leaveOn(b.leave, ctx) ? (
        <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
          {b.tiles.map((s, i) => (
            <StatBox key={i} s={s} ctx={ctx} big />
          ))}
          {leaveOn(b.leave, ctx) ? (
            <StatBox s={{ label: "Leave", value: `${ctx.m.values.leave}h`, caption: b.leave === "types" ? leaveCaption(ctx) : undefined, background: "peach" }} ctx={ctx} big />
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

function Headline({ b, ctx, gap }: { b: Extract<Block, { type: "headline" }>; ctx: Ctx; gap: number }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: gap, paddingBottom: b.rule ? 8 : 0, borderBottomWidth: b.rule ? 1.5 : 0, borderBottomColor: ctx.color("ink") }}>
      <View style={{ flexDirection: "column", gap: 2, maxWidth: "60%" }}>
        {b.left.map((l, i) => (
          <LineText key={i} l={l} ctx={ctx} />
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 5, alignItems: "flex-end" }}>
        {b.stats.map((s, i) => (
          <StatBox key={i} s={s} ctx={ctx} big={false} />
        ))}
        {leaveOn(b.leave, ctx) && b.leave === "total" ? <StatBox s={{ label: "Leave", value: `${ctx.m.values.leave}h`, background: LEAVE_SOFT }} ctx={ctx} big={false} /> : null}
        {leaveOn(b.leave, ctx) && b.leave === "types" ? (
          // a Leave group: its total, then a chip per kind of leave
          <View style={{ backgroundColor: "#fff7ec", borderRadius: 7, padding: 3, gap: 3 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10, paddingHorizontal: 3, fontSize: 6.5, color: LEAVE_INK, ...ctx.weight("heavy") }}>
              <Text>LEAVE</Text>
              <Text>{ctx.m.values.leave}h</Text>
            </View>
            <View style={{ flexDirection: "row", gap: 3 }}>
              {ctx.m.leaveTypes.map((t) => (
                <View key={t.name} style={{ backgroundColor: "#fde3c0", borderRadius: 5, paddingVertical: 3, paddingHorizontal: 5 }}>
                  <Text style={{ fontSize: 6.5, color: LEAVE_INK, ...ctx.weight("bold") }}>{shortLeave(t.name)}</Text>
                  <Text style={{ fontSize: 10, ...ctx.weight("heavy") }}>{fmtHours(t.min)}h</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  )
}

function Fields({ b, ctx, gap }: { b: Extract<Block, { type: "fields" }>; ctx: Ctx; gap: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 18, marginBottom: gap, alignItems: "flex-end" }}>
      {b.fields.map((f, i) => (
        <View key={i} style={{ flex: f.flex, flexDirection: "column", gap: 4 }}>
          <Text style={{ fontSize: b.labelSize, ...ctx.weight("heavy") }}>{fill(f.label, ctx.m.values)}</Text>
          <Text style={{ backgroundColor: ctx.color(b.boxBackground), padding: 7, fontSize: b.valueSize, ...ctx.weight("bold") }}>{fill(f.value, ctx.m.values)}</Text>
        </View>
      ))}
    </View>
  )
}

function Signatures({ b, ctx, gap }: { b: Extract<Block, { type: "signatures" }>; ctx: Ctx; gap: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 22, marginBottom: gap }} wrap={false}>
      {b.labels.map((l, i) => (
        <View key={i} style={{ flex: i === b.labels.length - 1 && b.labels.length > 2 ? 0.6 : 1 }}>
          <View style={{ height: 24, borderBottomWidth: 0.75, borderBottomColor: ctx.color("ink") }} />
          <Text style={{ fontSize: 7.5, marginTop: 3, color: ctx.color("muted"), ...ctx.weight("bold") }}>{fill(l, ctx.m.values)}</Text>
        </View>
      ))}
    </View>
  )
}

// ---------- the hours table ----------

type Col = { field: Column["field"]; label: string; width: number | "flex"; align: "left" | "center" | "right"; group?: string; bold: boolean }
const NUMERIC = new Set(["hours", "normal", "ot15", "ot2", "overtime"])
const DEFAULT_LABEL: Record<string, string> = {
  day: "Day", weekday: "Day", date: "Date", job: "Job / site", description: "Job description", jobHours: "Jobs", start: "Start", finish: "Finish", time: "Time", break: "Break",
  hours: "Hours", normal: "Normal", overtime: "OT", ot15: "1.5×", ot2: "2×", addons: "Add-ons", notes: "Notes",
}

/** The layout's columns, with overtime as one column or two (1.5× and 2×) depending on Settings. */
function columnsOf(cols: Column[], m: Model): Col[] {
  return cols.flatMap((c): Col[] => {
    const base: Omit<Col, "field" | "label"> = {
      width: c.width ?? (NUMERIC.has(c.field) ? 40 : "flex"),
      align: c.align ?? (NUMERIC.has(c.field) ? "right" : "left"),
      group: c.group,
      bold: c.bold ?? false,
    }
    if (c.field === "overtime") {
      if (m.split) {
        // a blank label (as on a paper form, under a HOURS heading) gives the plain rates: 1.5 and 2
        const plain = c.label === ""
        return [
          { ...base, field: "ot15", label: plain ? "1.5" : "1.5×" },
          { ...base, field: "ot2", label: plain ? "2" : "2×" },
        ]
      }
      return [{ ...base, field: "overtime", label: c.label || "OT" }]
    }
    return [{ ...base, field: c.field, label: c.label ?? DEFAULT_LABEL[c.field] }]
  })
}

type RowData = { kind: "entry" | "day"; day: DayVM; entryIndex: number; first: boolean; last: boolean }

function cell(field: Col["field"], r: RowData, m: Model): React.ReactNode {
  const d = r.day
  const e = r.kind === "entry" ? d.entries[r.entryIndex] : undefined
  const dayOnly = r.kind === "day" || r.first // day-level values go on the day's first row
  const hoursMode = m.mode === "HOURS"
  const starts = d.entries.map((x) => x.start).filter((x): x is number => x != null)
  const finishes = d.entries.map((x) => x.finish).filter((x): x is number => x != null)
  switch (field) {
    case "day":
      return dayOnly ? dayShort(d.date) : ""
    case "weekday":
      return dayOnly ? `${weekdayName(d.date).toUpperCase()}\n` : "" // drawn as the day's name and date, one under the other
    case "date":
      return dayOnly ? `${dayShort(d.date).split(" ")[1]} ${monthOf(d.date)}` : ""
    case "job":
      return e ? e.job : d.entries.map((x) => x.job).join(", ")
    case "description": {
      if (!d.entries.length) return d.addons.length && m.showNotes ? d.addons.join(", ") : ""
      const lines = d.entries.map((x) => (hoursMode && !notWorked(x) ? `${x.job}   ${fmtTime(x.start)} – ${fmtTime(x.finish)}` : `${x.job}   ${fmtHours(x.spanMin)}h`))
      const extra = [d.breakMin ? `${showBreak(d.breakMin)} break` : "", ...(m.showNotes ? [...d.addons, d.notes] : [])].filter(Boolean).join(" · ")
      return [...lines, extra].filter(Boolean).join("\n")
    }
    case "jobHours":
      return d.entries.map((x) => `${x.job.split(" · ")[0]} ${fmtHours(x.netMin)}`).join(" · ")
    case "start":
      return e ? fmtTime(e.start) : starts.length ? fmtTime(Math.min(...starts)) : ""
    case "finish":
      return e ? fmtTime(e.finish) : finishes.length ? fmtTime(Math.max(...finishes)) : ""
    case "time":
      if (e) return hoursMode && !notWorked(e) ? `${fmtTime(e.start)} – ${fmtTime(e.finish)}` : ""
      return starts.length && finishes.length ? `${fmtTime(Math.min(...starts))} – ${fmtTime(Math.max(...finishes))}` : ""
    case "break":
      return dayOnly && d.breakMin ? `${d.breakMin}m` : ""
    case "hours":
      if (e) return fmtHours(notWorked(e) || d.entries.filter((x) => !notWorked(x)).length > 1 ? e.spanMin : d.workedMin)
      return d.entries.length ? fmtHours(d.workedMin + d.holidayMin + d.leaveMin) : ""
    case "normal":
      return dayOnly && d.entries.length ? fmtHours(d.normalMin) : ""
    case "overtime":
      return dayOnly ? fmtHours(d.otMin, true) : ""
    case "ot15":
      return dayOnly ? fmtHours(d.ot15Min, true) : ""
    case "ot2":
      return dayOnly ? fmtHours(d.ot2Min, true) : ""
    case "addons":
      return dayOnly && m.showNotes ? d.addons.join(", ") : ""
    case "notes":
      return r.last && m.showNotes ? d.notes : ""
  }
}

function totalCell(field: Col["field"], m: Model) {
  const t = m.t
  switch (field) {
    case "hours":
      return fmtHours(t.totalMin)
    case "normal":
      return fmtHours(t.normalMin)
    case "overtime":
      return fmtHours(t.otMin)
    case "ot15":
      return fmtHours(t.ot15Min)
    case "ot2":
      return fmtHours(t.ot2Min)
    default:
      return null
  }
}

function Table({ b, ctx, gap }: { b: Extract<Block, { type: "table" }>; ctx: Ctx; gap: number }) {
  const { m } = ctx
  const cols = columnsOf(b.columns, m)
  const fs = b.fontSize ?? ctx.fs
  const lineColor = ctx.color("line")
  const border = b.grid ? { borderRightWidth: 0.75, borderRightColor: lineColor } : {}
  const widthStyle = (c: Col): Style => (c.width === "flex" ? { flex: 1 } : { width: c.width })
  const pad = b.grid ? 5 : 4

  const headStyle: Style =
    b.header === "band"
      ? { backgroundColor: ctx.color("brand"), color: "#ffffff", fontSize: fs * 0.9, ...ctx.weight("heavy") }
      : b.header === "dark"
        ? { backgroundColor: ctx.color("ink"), color: "#ffffff", fontSize: fs * 0.9, ...ctx.weight("bold") }
        : { color: ctx.color("muted"), fontSize: fs * 0.8, borderBottomWidth: 1, borderBottomColor: ctx.color("ink"), letterSpacing: 0.4, ...ctx.weight("bold") }

  // a heading above columns that share a group (e.g. HOURS over NORMAL / 1.5 / 2)
  const groups: { label?: string; width: number | "flex" }[] = []
  for (const c of cols) {
    const last = groups[groups.length - 1]
    if (c.group && last?.label === c.group && last.width !== "flex" && c.width !== "flex") last.width += c.width
    else groups.push({ label: c.group, width: c.width })
  }
  const hasGroups = cols.some((c) => c.group)

  // the rows, week by week
  const shown = (d: DayVM) => d.entries.length > 0 || b.emptyDays
  const sections = m.weeks.map((w) => ({ w, days: m.days.filter((d) => w.dates.includes(d.date) && shown(d)) }))
  const rowsOf = (days: DayVM[]): RowData[] =>
    days.flatMap((d): RowData[] =>
      b.rows === "day" || !d.entries.length
        ? [{ kind: "day" as const, day: d, entryIndex: 0, first: true, last: true }]
        : d.entries.map((_, i) => ({ kind: "entry" as const, day: d, entryIndex: i, first: i === 0, last: i === d.entries.length - 1 }))
    )

  const outer = b.grid ? { borderWidth: 0.75, borderColor: lineColor, borderRightWidth: 0 } : {}
  // zebra stripes go day by day (a day's jobs share a stripe)
  const stripe = new Map(m.days.filter(shown).map((d, i) => [d.date, i % 2 === 1]))
  const firstNumeric = cols.findIndex((c) => NUMERIC.has(c.field))
  const labelCols = firstNumeric === -1 ? cols : cols.slice(0, firstNumeric)
  const labelWidth: Style = labelCols.some((c) => c.width === "flex") ? { flex: 1 } : { width: labelCols.reduce((x, c) => x + (c.width as number), 0) }

  return (
    <View style={{ marginBottom: gap }}>
      {hasGroups ? (
        <View style={{ flexDirection: "row" }}>
          {groups.map((g, i) => (
            <Text
              key={i}
              style={{
                ...(g.width === "flex" ? { flex: 1 } : { width: g.width }),
                textAlign: "center",
                paddingVertical: 3,
                ...(g.label ? { ...headStyle, opacity: 0.75, borderLeftWidth: 0.75, borderLeftColor: "#ffffff" } : {}),
              }}
            >
              {g.label ? fill(g.label, m.values) : ""}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", ...headStyle, ...(b.header !== "plain" ? { backgroundColor: undefined } : {}) }}>
        {cols.map((c, i) => (
          <Text
            key={i}
            style={{
              ...widthStyle(c),
              // a blank heading on a band or dark header is left white, like the corner of a paper form
              backgroundColor: b.header === "plain" || c.label === "" ? undefined : (headStyle.backgroundColor as string),
              textAlign: b.header === "band" ? "center" : c.align,
              paddingVertical: b.header === "plain" ? 4 : 5,
              paddingHorizontal: pad,
              borderLeftWidth: b.header === "band" && i ? 0.75 : 0,
              borderLeftColor: "#ffffff",
            }}
          >
            {fill(c.label, m.values)}
          </Text>
        ))}
      </View>
      <View style={outer}>
        {sections.map(({ w, days }) => (
          <View key={w.n}>
            {m.weeks.length > 1 && b.weekHeadings ? (
              <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: 7, paddingBottom: 3, paddingHorizontal: b.grid ? pad : 0, borderBottomWidth: b.grid ? 0.75 : 0, borderBottomColor: lineColor, borderTopWidth: 0.75, borderTopColor: lineColor, fontSize: fs * 0.8, color: ctx.color("muted"), letterSpacing: 0.4, ...ctx.weight("heavy") }} wrap={false}>
                <Text>{w.label.toUpperCase()}</Text>
                <Text>{fmtHours(w.totalMin)}h</Text>
              </View>
            ) : null}
            {rowsOf(days).map((r, i) => {
              const rowBorder = b.grid || r.first ? { borderTopWidth: b.grid ? 0 : 0.5, borderBottomWidth: b.grid ? 0.75 : 0, borderColor: lineColor } : {}
              return (
                <View key={i} wrap={false} style={{ flexDirection: "row", minHeight: b.minRowHeight || undefined, backgroundColor: b.zebra && stripe.get(r.day.date) ? ctx.color(b.zebra) : undefined, ...rowBorder }}>
                  {cols.map((c, j) => {
                    const v = cell(c.field, r, m)
                    const isWeekday = c.field === "weekday" && typeof v === "string" && v.includes("\n")
                    return (
                      <View key={j} style={{ ...widthStyle(c), paddingVertical: pad, paddingHorizontal: pad, ...(j < cols.length - 1 ? border : {}) }}>
                        {isWeekday ? (
                          <>
                            <Text style={{ fontSize: fs * 0.82, ...ctx.weight("heavy") }}>{(v as string).split("\n")[0]} DATE:</Text>
                            <Text style={{ fontSize: fs * 1.1, marginTop: 2, ...ctx.weight("bold") }}>{dayShort(r.day.date).split(" ")[1]} {monthOf(r.day.date)}</Text>
                          </>
                        ) : (
                          <Text style={{ textAlign: c.align, ...(c.bold || (c.field === "job" && r.kind === "entry") ? ctx.weight("bold") : {}) }}>{v}</Text>
                        )}
                      </View>
                    )
                  })}
                </View>
              )
            })}
          </View>
        ))}
      </View>
      {b.totalRow ? (
        <View wrap={false} style={{ flexDirection: "row", borderTopWidth: 1.25, borderTopColor: ctx.color("ink"), backgroundColor: b.grid ? "#f2f2f2" : undefined, ...(b.grid ? { borderWidth: 0.75, borderColor: lineColor, borderTopWidth: 0 } : {}), fontSize: fs * 1.1, ...ctx.weight("heavy") }}>
          <Text style={{ ...labelWidth, paddingVertical: 6, paddingHorizontal: pad, textAlign: b.grid ? "right" : "left" }}>{fill(b.totalLabel, m.values)}</Text>
          {firstNumeric === -1
            ? null
            : cols.slice(firstNumeric).map((c, i) => (
                <Text key={i} style={{ ...widthStyle(c), textAlign: c.align, paddingVertical: 6, paddingHorizontal: pad, borderLeftWidth: b.grid ? 0.75 : 0, borderLeftColor: lineColor }}>
                  {totalCell(c.field, m) ?? ""}
                </Text>
              ))}
        </View>
      ) : null}
    </View>
  )
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const monthOf = (d: string) => MONTHS[Number(d.slice(5, 7)) - 1]

// ---------- totals ----------

const GROUPS = {
  worked: { band: "#efebfe", ink: "#4b3a9e" },
  leave: { band: "#fff0dc", ink: "#7a4a12" },
  holidays: { band: "#f4f4f7", ink: "#55536e" },
}

/** The hours to be paid, grouped (see the "totals" block in spec.ts). Like the mockup: tinted group bands with their totals. */
function Totals({ b, ctx, gap }: { b: Extract<Block, { type: "totals" }>; ctx: Ctx; gap: number }) {
  const { m } = ctx
  const all = rundownFor(m.days, m.dayMin)
  const weeks = b.weeks && m.weeks.length > 1 ? m.weeks.map((w) => ({ label: `Week ${w.n}`, r: rundownFor(m.days.filter((d) => w.dates.includes(d.date)), m.dayMin) })) : []
  const W = 50
  const days = (n: number) => (n ? String(n).replace(/\.0$/, "") : "")
  const h = (n: number) => fmtHours(n)
  const pick = <T,>(r: typeof all, f: (r: typeof all) => T) => f(r)

  // rows: [label, days, per-week, total]
  type Row = { label: string; days: string; weeks: string[]; total: string }
  const row = (label: string, f: (r: typeof all) => number, d: string): Row => ({ label, days: d, weeks: weeks.map((w) => h(pick(w.r, f))), total: h(f(all)) })
  const groups: { key: keyof typeof GROUPS; label: string; head: Row; rows: Row[] }[] = []
  groups.push({
    key: "worked",
    label: "Worked",
    head: row("Worked", (r) => r.workedNormal + r.ot, days(all.workedDays)),
    rows: [
      row("Normal", (r) => r.workedNormal, days(all.workedDays)),
      ...(m.split
        ? [row("Overtime 1.5×", (r) => r.ot15, ""), row("Overtime 2×", (r) => r.ot2, "")]
        : [row("Overtime", (r) => r.ot, days(all.otDays))]),
    ],
  })
  if (all.leave.length) {
    const lm = (r: typeof all) => r.leave.reduce((t, x) => t + x.min, 0)
    groups.push({
      key: "leave",
      label: "Leave",
      head: row("Leave", lm, days(all.leave.reduce((t, x) => t + x.days, 0))),
      rows: all.leave.map((l) => row(l.name, (r) => r.leave.find((x) => x.name === l.name)?.min ?? 0, days(l.days))),
    })
  }
  if (all.holidays.length) {
    const hm = (r: typeof all) => r.holidays.reduce((t, x) => t + x.min, 0)
    groups.push({
      key: "holidays",
      label: "Public holidays",
      head: row("Public holidays", hm, days(all.holidays.reduce((t, x) => t + x.days, 0))),
      rows: all.holidays.map((x) => row(x.name, (r) => r.holidays.find((y) => y.name === x.name)?.min ?? 0, days(x.days))),
    })
  }

  const cells = (r: Row, style: Style = {}) => (
    <>
      {weeks.map((_, i) => (
        <Text key={i} style={{ width: W, textAlign: "right", ...style }}>
          {r.weeks[i]}
        </Text>
      ))}
      {b.days ? <Text style={{ width: 40, textAlign: "right", color: ctx.color("muted"), ...style }}>{r.days}</Text> : null}
      <Text style={{ width: W, textAlign: "right", ...style }}>{r.total}</Text>
    </>
  )

  return (
    <View style={{ marginBottom: gap }} wrap={false}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 4 }}>
        <Text style={{ fontSize: 12, ...ctx.weight("heavy") }}>{fill(b.title, m.values)}</Text>
        <Text style={{ fontSize: 7.5, color: ctx.color("muted") }}>hours to be paid</Text>
      </View>
      <View style={{ flexDirection: "row", borderTopWidth: 1.5, borderTopColor: ctx.color("ink"), paddingTop: 4, paddingBottom: 3, fontSize: 7, color: ctx.color("muted"), ...ctx.weight("bold") }}>
        <Text style={{ flex: 1 }}> </Text>
        {cells({ label: "", days: "DAYS", weeks: weeks.map((w) => w.label.toUpperCase()), total: weeks.length ? "TOTAL" : "HOURS" })}
      </View>
      {groups.map((g) => (
        <View key={g.key} style={{ marginBottom: 5 }}>
          <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: GROUPS[g.key].band, borderRadius: 5, paddingVertical: 5, paddingHorizontal: 6 }}>
            <Text style={{ flex: 1, fontSize: 8.5, letterSpacing: 0.3, color: GROUPS[g.key].ink, ...ctx.weight("heavy") }}>{g.label.toUpperCase()}</Text>
            {cells(g.head, { fontSize: 10.5, ...ctx.weight("heavy") })}
          </View>
          {g.rows.map((r) => (
            <View key={r.label} style={{ flexDirection: "row", paddingVertical: 3.5, paddingLeft: 14, paddingRight: 6, borderBottomWidth: 0.5, borderBottomColor: ctx.color("line") }}>
              <Text style={{ flex: 1 }}>{r.label}</Text>
              {cells(r, ctx.weight("bold"))}
            </View>
          ))}
        </View>
      ))}
      <View style={{ flexDirection: "row", alignItems: "flex-end", borderTopWidth: 1.5, borderTopColor: ctx.color("ink"), paddingTop: 6, paddingHorizontal: 6 }}>
        <Text style={{ flex: 1, fontSize: 10, ...ctx.weight("heavy") }}>Total to be paid</Text>
        {cells({ label: "", days: days(all.paidDays), weeks: weeks.map((w) => h(w.r.total)), total: h(all.total) }, { fontSize: 12, ...ctx.weight("heavy") })}
      </View>
      {all.unpaid.length ? (
        <Text style={{ fontSize: 7.5, color: ctx.color("muted"), marginTop: 3, paddingHorizontal: 6 }}>
          Not in the total: {all.unpaid.map((x) => `${x.name} ${h(x.min)}h${/unpaid/i.test(x.name) ? "" : " (unpaid)"}`).join(" · ")}
        </Text>
      ) : null}
      {b.summary ? (
        <Text style={{ fontSize: 7.5, color: ctx.color("muted"), marginTop: 3, paddingHorizontal: 6 }}>
          Normal {h(all.normal)} (worked {h(all.workedNormal)}
          {all.leave.length ? ` + leave ${h(all.leave.reduce((t, x) => t + x.min, 0))}` : ""}
          {all.holidays.length ? ` + public holidays ${h(all.holidays.reduce((t, x) => t + x.min, 0))}` : ""}) · Overtime {h(all.ot)}
        </Text>
      ) : null}
    </View>
  )
}

// ---------- hours by job ----------

const TONES = ["#e6e0fd", "#fde8d0", "#f3fcc5"]

function JobSummary({ b, ctx, gap }: { b: Extract<Block, { type: "jobSummary" }>; ctx: Ctx; gap: number }) {
  const { m } = ctx
  const total = m.workedMin || 1
  const narrow = m.dates.length > 7
  return (
    <View style={{ marginBottom: gap }}>
      {b.title ? <Text style={{ fontSize: 11, marginBottom: 8, ...ctx.weight("heavy") }}>{fill(b.title, m.values)}</Text> : null}
      {b.cards ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
          {m.jobs.map((j, i) => (
            <View key={j.label} style={{ width: "31.8%", backgroundColor: TONES[i % 3], borderRadius: 10, padding: 10 }} wrap={false}>
              <Text style={{ fontSize: 8.5, ...ctx.weight("heavy") }}>{j.code}</Text>
              <Text style={{ fontSize: 8 }}>{j.name || " "}</Text>
              <Text style={{ fontSize: 17, marginTop: 4, ...ctx.weight("heavy") }}>{fmtHours(j.totalMin)}h</Text>
              <Text style={{ fontSize: 7.5, color: ctx.color("muted") }}>
                {Math.round((j.totalMin / total) * 100)}% · {Object.keys(j.byDay).length} {Object.keys(j.byDay).length === 1 ? "day" : "days"}
              </Text>
            </View>
          ))}
          {!m.jobs.length ? <Text style={{ color: ctx.color("muted") }}>No hours this {m.values.period}.</Text> : null}
        </View>
      ) : null}
      {b.matrix && m.jobs.length ? (
        <View>
          <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: ctx.color("ink"), paddingBottom: 3, fontSize: narrow ? 6.5 : 7.5, color: ctx.color("muted"), ...ctx.weight("bold") }} fixed>
            <Text style={{ flex: 1 }}>JOB / SITE</Text>
            {m.dates.map((d) => (
              <Text key={d} style={{ width: narrow ? 26 : 38, textAlign: "right" }}>
                {narrow ? dayShort(d).split(" ")[1] : dayShort(d)}
              </Text>
            ))}
            <Text style={{ width: 40, textAlign: "right" }}>TOTAL</Text>
          </View>
          {m.jobs.map((j) => (
            <View key={j.label} style={{ flexDirection: "row", paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: ctx.color("line"), fontSize: narrow ? 7.5 : undefined }} wrap={false}>
              <Text style={{ flex: 1, ...ctx.weight("bold") }}>{j.label}</Text>
              {m.dates.map((d) => (
                <Text key={d} style={{ width: narrow ? 26 : 38, textAlign: "right" }}>
                  {j.byDay[d] ? fmtHours(j.byDay[d]) : ""}
                </Text>
              ))}
              <Text style={{ width: 40, textAlign: "right", ...ctx.weight("heavy") }}>{fmtHours(j.totalMin)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", paddingTop: 5, borderTopWidth: 1.25, borderTopColor: ctx.color("ink"), ...ctx.weight("heavy"), fontSize: narrow ? 7.5 : undefined }}>
            <Text style={{ flex: 1 }}>Day total</Text>
            {m.days.map((d) => (
              <Text key={d.date} style={{ width: narrow ? 26 : 38, textAlign: "right" }}>
                {d.workedMin ? fmtHours(d.workedMin) : "–"}
              </Text>
            ))}
            <Text style={{ width: 40, textAlign: "right" }}>{fmtHours(m.workedMin)}</Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}

export const _styles = StyleSheet // keep the import (react-pdf's types)

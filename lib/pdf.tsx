import "server-only"
import path from "node:path"
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer"
import { addonLabel, addonsOf, daysWorked, endOf, periodNoun, weeksOf, type Sheet } from "@/lib/timesheets"
import { dateShort, dayShort, hoursLabel, periodWord, showHours, showTime, type WeekResult } from "@/lib/hours"
import { when } from "@/lib/email-html"

// The timesheet as an A4 PDF, attached to the email. Soft colours, kept light on ink so it prints well.

const FONT_DIR = path.join(process.cwd(), "node_modules/@fontsource/plus-jakarta-sans/files")
Font.register({
  family: "Jakarta",
  fonts: [500, 700, 800].map((w) => ({ src: path.join(FONT_DIR, `plus-jakarta-sans-latin-${w}-normal.woff`), fontWeight: w })),
})
Font.registerHyphenationCallback((word) => [word])

const C = { ink: "#1f1c3b", muted: "#6b6985", line: "#e3e2ec", hero: "#2b2849", a1: "#b8a5fa", a2: "#fddcb4", a3: "#e8fb4f", peach: "#fddcb4", red: "#fbe3e2", draft: "#e6e0fd" }
const W = { day: 52, a: 84, b: 56, hours: 44 }

const s = StyleSheet.create({
  page: { fontFamily: "Jakarta", fontSize: 9.5, color: C.ink, padding: 36, fontWeight: 500 },
  brand: { fontSize: 11, fontWeight: 800, marginBottom: 14 },
  hero: { backgroundColor: C.hero, color: "#ffffff", borderRadius: 14, padding: 16, marginBottom: 14 },
  eyebrow: { fontSize: 8, fontWeight: 700, color: C.a1, letterSpacing: 0.8, textTransform: "uppercase" },
  name: { fontSize: 20, fontWeight: 800, marginTop: 4 },
  meta: { fontSize: 8.5, color: "#d8d6ea", marginTop: 3 },
  tiles: { flexDirection: "row", gap: 8, marginTop: 12 },
  tile: { flex: 1, borderRadius: 10, padding: 9, color: C.ink },
  tileLabel: { fontSize: 8, fontWeight: 700 },
  tileValue: { fontSize: 16, fontWeight: 800, marginTop: 2 },
  tileSub: { fontSize: 7, marginTop: 1 },
  banner: { borderRadius: 10, padding: 10, marginBottom: 12, fontSize: 9 },
  th: { flexDirection: "row", borderBottomWidth: 0.75, borderBottomColor: C.ink, paddingBottom: 4, fontSize: 7.5, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  tr: { flexDirection: "row", paddingVertical: 5 },
  dayTop: { borderTopWidth: 0.5, borderTopColor: C.line },
  strong: { fontWeight: 800 },
  note: { fontSize: 7.5, color: C.muted, marginTop: 1 },
  weekHead: { flexDirection: "row", borderTopWidth: 1, borderTopColor: C.line, paddingTop: 9, paddingBottom: 3, fontSize: 7.5, fontWeight: 800, color: C.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  total: { flexDirection: "row", borderTopWidth: 1.25, borderTopColor: C.ink, paddingTop: 7, marginTop: 2, fontWeight: 800, fontSize: 11 },
  foot: { position: "absolute", bottom: 20, left: 36, right: 36, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: C.muted },
})

export async function pdfOf(sheet: Sheet, t: WeekResult, banner?: { tone: "amended" | "ignore" | "draft"; text: string }) {
  const end = endOf(sheet)
  const totals = sheet.mode === "TOTALS"
  const addons = addonsOf(sheet)
  const doc = (
    <Document title={`Timesheet ${sheet.user.name} ${periodWord(sheet.periodDays)} ending ${end}`} author="Clock'd">
      <Page size="A4" style={s.page}>
        <Text style={s.brand}>Clock&apos;d</Text>
        {banner ? <Text style={[s.banner, { backgroundColor: banner.tone === "amended" ? C.peach : banner.tone === "draft" ? C.draft : C.red }]}>{banner.text}</Text> : null}
        <View style={s.hero}>
          <Text style={s.eyebrow}>Timesheet · {periodWord(sheet.periodDays)} ending {dateShort(end, true)}</Text>
          <Text style={s.name}>{sheet.user.name}</Text>
          <Text style={s.meta}>
            {sheet.user.email}
            {sheet.sentAt ? ` · sent ${when(sheet.sentAt)}` : ""}
            {sheet.amendedAt ? ` · amended ${when(sheet.amendedAt)}` : ""}
          </Text>
          <View style={s.tiles}>
            <Tile bg={C.a1} label="Total hours" value={hoursLabel(t.totalMin)} />
            <Tile bg={C.a2} label="Days worked" value={String(daysWorked(sheet))} />
            <Tile bg={C.a3} label="Overtime" value={hoursLabel(t.otMin)} sub={totals ? "As entered" : undefined} />
          </View>
        </View>

        <View style={s.th}>
          <Text style={{ width: W.day }}>Day</Text>
          <Text style={{ flex: 1 }}>Job / site</Text>
          <Text style={{ width: W.a }}>{totals ? "Normal" : "Time"}</Text>
          <Text style={{ width: W.b }}>{totals ? "Overtime" : "Break"}</Text>
          <Text style={{ width: W.hours, textAlign: "right" }}>Hours</Text>
        </View>
        {weeksOf(sheet, t).map((w, _, all) => (
          <View key={w.n}>
            {all.length > 1 ? (
              <View style={s.weekHead} wrap={false}>
                <Text style={{ flex: 1 }}>{w.label}</Text>
                <Text>{hoursLabel(w.totalMin)}</Text>
              </View>
            ) : null}
            {w.rows.map((r, i) => {
              const newDay = r.first
              return (
                <View key={i} style={[s.tr, newDay ? s.dayTop : {}]} wrap={false}>
                  <Text style={[{ width: W.day }, s.strong]}>{newDay ? dayShort(r.date) : ""}</Text>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ fontWeight: 700 }}>{r.job}</Text>
                    {r.note ? <Text style={s.note}>{r.note}</Text> : null}
                  </View>
                  <Text style={{ width: W.a }}>{totals ? showHours(r.normalMin ?? 0) : `${showTime(r.start)} – ${showTime(r.finish)}`}</Text>
                  <Text style={{ width: W.b, color: C.muted }}>{totals ? (r.otMin ? showHours(r.otMin) : "–") : r.breakMin != null ? (r.breakMin ? `${r.breakMin}m` : "–") : ""}</Text>
                  <Text style={[{ width: W.hours, textAlign: "right" }, s.strong]}>{showHours(r.hoursMin)}</Text>
                </View>
              )
            })}
            {all.length > 1 && !w.rows.length ? <Text style={[s.note, { paddingVertical: 5 }]}>No hours</Text> : null}
          </View>
        ))}
        <View style={s.total}>
          <Text style={{ flex: 1 }}>{periodNoun(sheet.periodDays)} total{t.otMin ? `  (incl. ${showHours(t.otMin)}h overtime)` : ""}</Text>
          <Text>{hoursLabel(t.totalMin)}</Text>
        </View>
        {addons.length ? (
          <Text style={{ marginTop: 14, fontSize: 9 }}>
            <Text style={{ fontWeight: 700 }}>Add-ons: </Text>
            {addons.map((a) => `${addonLabel(a.addon)} (${dayShort(a.date)})`).join(", ")}
          </Text>
        ) : null}
        <View style={s.foot} fixed>
          <Text>Made by Clock&apos;d</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
  return renderToBuffer(doc)
}

function Tile({ bg, label, value, sub }: { bg: string; label: string; value: string; sub?: string }) {
  return (
    <View style={[s.tile, { backgroundColor: bg }]}>
      <Text style={s.tileLabel}>{label}</Text>
      <Text style={s.tileValue}>{value}</Text>
      {sub ? <Text style={s.tileSub}>{sub}</Text> : null}
    </View>
  )
}

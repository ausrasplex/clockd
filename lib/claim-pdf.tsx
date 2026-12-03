import "server-only"
import React from "react"
import { Document, Image, Page, Text, View, renderToBuffer } from "@react-pdf/renderer"
import "@/lib/pdf/render" // registers the Jakarta font
import { dayShort } from "@/lib/hours"
import { showMoney } from "@/lib/money"
import { claimRef } from "@/lib/claims"
import { claimSpan, dateOf, paidLabel, type FullClaim } from "@/lib/claim-data"
import { readReceiptFile } from "@/lib/receipts/files"

// The claim's summary PDF: a page with the totals and every receipt, then a page per photo receipt.
// PDF receipts are listed, and travel as their own files.

const C = { ink: "#1f1c3b", muted: "#6b6985", line: "#e3e2ec", hero: "#2b2849", lilac: "#b8a5fa", peach: "#fddcb4", lime: "#e8fb4f" }

export async function claimPdf(c: FullClaim, company: string) {
  const photos = await Promise.all(c.receipts.map(async (r) => (r.mime.startsWith("image/") ? { r, data: await readReceiptFile(r.file).catch(() => null) } : null)))
  const tile = (bg: string, label: string, value: string, sub: string) => (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: 8, padding: 10 }}>
      <Text style={{ fontSize: 8, fontWeight: 700 }}>{label}</Text>
      <Text style={{ fontSize: 17, fontWeight: 800, marginTop: 2 }}>{value}</Text>
      <Text style={{ fontSize: 7.5, marginTop: 2 }}>{sub}</Text>
    </View>
  )
  const cell = { paddingVertical: 6, paddingRight: 6, fontSize: 8.5 }
  return renderToBuffer(
    <Document title={`Expense claim ${claimRef(c.id)} · ${c.user.name}`} author="Clock'd">
      <Page size="A4" style={{ padding: 36, fontFamily: "Jakarta", color: C.ink, fontSize: 9 }}>
        <View style={{ backgroundColor: C.hero, borderRadius: 12, padding: 16, color: "#ffffff" }}>
          <Text style={{ fontSize: 8, fontWeight: 700, letterSpacing: 1, color: C.lilac }}>EXPENSE CLAIM · {claimSpan(c).toUpperCase()}{company ? ` · ${company.toUpperCase()}` : ""}</Text>
          <Text style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>{c.user.name}</Text>
          <Text style={{ fontSize: 8.5, color: "#d8d6ea", marginTop: 2 }}>
            {claimRef(c.id)} · {c.receipts.length} receipt{c.receipts.length === 1 ? "" : "s"}
            {c.sentAt ? ` · sent ${c.sentAt.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: process.env.TZ || "Australia/Melbourne" })}` : ""}
          </Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12, color: C.ink }}>
            {tile(C.lilac, "To reimburse", showMoney(c.owedCents), "Cash and personal cards")}
            {tile(C.peach, "On business cards", showMoney(c.cardCents), "Not owed")}
            {tile(C.lime, "GST included", showMoney(c.gstCents), `Total ${showMoney(c.totalCents)}`)}
          </View>
        </View>
        <View style={{ marginTop: 14 }}>
          <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: C.ink, paddingBottom: 4, color: C.muted, fontSize: 7.5, fontWeight: 700 }}>
            <Text style={{ width: 22 }}>#</Text>
            <Text style={{ width: 52 }}>Date</Text>
            <Text style={{ flex: 1 }}>Store and note</Text>
            <Text style={{ width: 110 }}>Job or site</Text>
            <Text style={{ width: 80 }}>Paid with</Text>
            <Text style={{ width: 56, textAlign: "right" }}>Amount</Text>
          </View>
          {c.receipts.map((r, i) => (
            <View key={r.id} wrap={false} style={{ flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: C.line }}>
              <Text style={{ ...cell, width: 22, fontWeight: 800 }}>{i + 1}</Text>
              <Text style={{ ...cell, width: 52, fontWeight: 700 }}>{dayShort(dateOf(r))}</Text>
              <View style={{ ...cell, flex: 1 }}>
                <Text style={{ fontWeight: 700 }}>{r.store}</Text>
                <Text style={{ color: C.muted, fontSize: 7.5 }}>{[r.category, r.note, r.abn ? `ABN ${r.abn}` : ""].filter(Boolean).join(" · ")}</Text>
              </View>
              <Text style={{ ...cell, width: 110 }}>{r.jobLabel || "–"}</Text>
              <Text style={{ ...cell, width: 80, color: C.muted }}>{paidLabel(r)}</Text>
              <View style={{ ...cell, width: 56, paddingRight: 0, alignItems: "flex-end" }}>
                <Text style={{ fontWeight: 800 }}>{showMoney(r.totalCents)}</Text>
                <Text style={{ color: C.muted, fontSize: 7 }}>GST {showMoney(r.gstCents)}</Text>
              </View>
            </View>
          ))}
          <View style={{ flexDirection: "row", borderTopWidth: 1.5, borderTopColor: C.ink, paddingTop: 6, marginTop: -0.5 }}>
            <Text style={{ flex: 1, fontWeight: 800 }}>Total</Text>
            <Text style={{ fontWeight: 800, fontSize: 11 }}>{showMoney(c.totalCents)}</Text>
          </View>
        </View>
        <Text style={{ marginTop: 16, fontSize: 7.5, color: C.muted }}>
          Receipts follow, numbered as above.{c.receipts.some((r) => r.mime === "application/pdf") ? " PDF receipts are separate files." : ""}
        </Text>
      </Page>
      {photos.map((p, i) =>
        p?.data ? (
          <Page key={p.r.id} size="A4" style={{ padding: 36, fontFamily: "Jakarta", color: C.ink }}>
            <Text style={{ fontSize: 11, fontWeight: 800, marginBottom: 8 }}>
              {i + 1}. {p.r.store} · {dayShort(dateOf(p.r))} · {showMoney(p.r.totalCents)}
            </Text>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf images have no alt */}
            <Image src={{ data: p.data, format: "jpg" }} style={{ maxHeight: 700, objectFit: "contain" }} />
          </Page>
        ) : null
      )}
    </Document>
  )
}

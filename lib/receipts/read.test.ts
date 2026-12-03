import { test } from "node:test"
import assert from "node:assert/strict"
import { readReceiptText } from "./read.ts"
import { gstOf, parseMoney, showMoney } from "../money.ts"

const FUEL = `METRO FUEL SOUTHBANK
ABN 51 824 753 556
123 City Rd Southbank VIC
TAX INVOICE
02/12/2026 07:41
Diesel P4
64.37 L @ 1.989/L 128.03
Coffee 4.50
TOTAL $132.53
GST INCLUDED $12.05
VISA sokkkok RRR **% 4417
Thank you`

test("reads a fuel receipt", () => {
  assert.deepEqual(readReceiptText(FUEL), { store: "Metro Fuel Southbank", date: "2026-12-02", totalCents: 13253, gstCents: 1205, abn: "51824753556", last4: "4417" })
})

test("subtotals and totals on the next line", () => {
  const r = readReceiptText(`Tax Invoice\nHardware House Pty Ltd\nDate: 1 Dec 2026\nSubtotal 78.55\nGST 7.85\nTotal\n$86.40\nMastercard xxxx 0932`)
  assert.equal(r.store, "Hardware House Pty Ltd")
  assert.equal(r.date, "2026-12-01")
  assert.equal(r.totalCents, 8640)
  assert.equal(r.gstCents, 785)
  assert.equal(r.last4, "0932")
})

test("falls back to the biggest amount; leaves out what it can't find", () => {
  const r = readReceiptText(`CityPark\nEntry 08:02 Exit 12:10\nParking fee 24.00\nPaid 24.00`)
  assert.equal(r.totalCents, 2400)
  assert.equal(r.gstCents, undefined)
  assert.equal(r.date, undefined)
})

test("money", () => {
  assert.equal(parseMoney("$1,234.50"), 123450)
  assert.equal(parseMoney("12"), 1200)
  assert.equal(parseMoney("12.345"), null)
  assert.equal(showMoney(123450), "$1,234.50")
  assert.equal(showMoney(5), "$0.05")
  assert.equal(gstOf(8640), 785)
})

test("tile money rounds big amounts", async () => {
  const { tileMoney } = await import("../money.ts")
  assert.equal(tileMoney(128460), "$1,285")
  assert.equal(tileMoney(13253), "$132.53")
})

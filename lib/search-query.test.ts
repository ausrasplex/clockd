import { test } from "node:test"
import assert from "node:assert/strict"
import { allWordsIn, marked, readQuery, spanTouches } from "./search-query.ts"

const T = "2026-12-19" // a Saturday
const span = (q: string) => {
  const r = readQuery(q, T)
  return r.span ? `${r.span.from}..${r.span.to}` : null
}

test("days written the Australian way, and ISO", () => {
  assert.equal(span("17/12"), "2026-12-17..2026-12-17")
  assert.equal(span("17/12/26"), "2026-12-17..2026-12-17")
  assert.equal(span("3.2.2025"), "2025-02-03..2025-02-03")
  assert.equal(span("2026-12-17"), "2026-12-17..2026-12-17")
  // no year, and it hasn't come yet this year: last year's
  assert.equal(span("25/12"), "2025-12-25..2025-12-25")
  assert.equal(span("31/2"), null)
  assert.equal(span("13/13"), null)
})

test("days and months in words", () => {
  assert.equal(span("17 dec"), "2026-12-17..2026-12-17")
  assert.equal(span("17th December 2025"), "2025-12-17..2025-12-17")
  assert.equal(span("dec 17"), "2026-12-17..2026-12-17")
  assert.equal(span("Dec 2026"), "2026-12-01..2026-12-31")
  assert.equal(span("december"), "2026-12-01..2026-12-31")
  assert.equal(span("march"), "2026-03-01..2026-03-31")
  assert.equal(readQuery("Dec 2026", T).span?.label, "December 2026")
})

test("today, yesterday, this and last week and month", () => {
  assert.equal(span("today"), "2026-12-19..2026-12-19")
  assert.equal(span("yesterday"), "2026-12-18..2026-12-18")
  assert.equal(span("this week"), "2026-12-14..2026-12-20")
  assert.equal(span("last week"), "2026-12-07..2026-12-13")
  assert.equal(span("last month"), "2026-11-01..2026-11-30")
  assert.equal(readQuery("last month", "2026-01-10").span?.from, "2025-12-01")
})

test("a date and words together; job codes aren't dates", () => {
  const r = readQuery("Collins 17/12", T)
  assert.equal(r.span?.from, "2026-12-17")
  assert.deepEqual(r.words, ["Collins"])
  const j = readQuery("J-2214 · 18 Collins St", T)
  assert.equal(j.span, null)
  assert.deepEqual(j.words, ["J-2214", "18", "Collins", "St"])
  assert.equal(readQuery("annual leave last month", T).text, "annual leave")
  // "may" on its own is the month
  assert.equal(span("may"), "2026-05-01..2026-05-31")
})

test("spans, marks and matching", () => {
  assert.equal(spanTouches("2026-12-14", 7, { from: "2026-12-17", to: "2026-12-17", label: "" }), true)
  assert.equal(spanTouches("2026-12-07", 7, { from: "2026-12-17", to: "2026-12-17", label: "" }), false)
  assert.equal(spanTouches("2026-11-30", 14, { from: "2026-12-01", to: "2026-12-31", label: "" }), true)
  assert.deepEqual(marked("18 Collins St", ["collins"]), [
    { s: "18 ", hit: false },
    { s: "Collins", hit: true },
    { s: " St", hit: false },
  ])
  assert.equal(allWordsIn(["18 Collins St", "Annual Leave"], ["collins", "annual"]), true)
  assert.equal(allWordsIn(["18 Collins St"], ["collins", "annual"]), false)
})

test("keeps how the date was written", () => {
  assert.equal(readQuery("collins last week", T).spanText, "last week")
  assert.equal(readQuery("collins", T).spanText, "")
})

test("quoted phrases are looked for whole, and marked whole", () => {
  const r = readQuery('"J-2214 · 18 Collins St" last week', T)
  assert.deepEqual(r.words, ["J-2214 · 18 Collins St"])
  assert.equal(r.spanText, "last week")
  assert.deepEqual(marked("Christmas Shutdown", r.words), [{ s: "Christmas Shutdown", hit: false }])
  assert.deepEqual(marked("J-2214 · 18 Collins St fit-out", ["Collins", "J-2214 · 18 Collins St"]).filter((p) => p.hit).map((p) => p.s), ["J-2214 · 18 Collins St"])
})

test("leave leans to the nearest date, booked ahead or not", () => {
  const near = (q: string) => readQuery(q, T, "near").span?.from
  assert.equal(near("january"), "2027-01-01")
  assert.equal(near("5/1"), "2027-01-05")
  assert.equal(near("june"), "2026-06-01")
  assert.equal(near("november"), "2026-11-01")
  // timesheets still look back
  assert.equal(readQuery("january", T).span?.from, "2026-01-01")
})

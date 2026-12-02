import { test } from "node:test"
import assert from "node:assert/strict"
import { computeWeek, mondayOf, parseHours, parseTime, showHours, weekRange, today, type DayIn } from "./hours.ts"

const rules = { dailyMin: 480, weeklyMin: 2280, weekendAllOt: false }
const day = (date: string, spans: [number, number][], breakMin = 30): DayIn => ({
  date,
  breakMin,
  entries: spans.map(([s, f]) => ({ startMin: s * 60, finishMin: f * 60 })),
})

test("weeks start on Monday", () => {
  assert.equal(mondayOf("2026-12-03"), "2026-11-30")
  assert.equal(mondayOf("2026-11-30"), "2026-11-30")
  assert.equal(mondayOf("2026-12-06"), "2026-11-30")
  assert.equal(weekRange("2026-11-30"), "30 Nov – 6 Dec")
  assert.equal(weekRange("2026-12-07"), "7 – 13 Dec")
})

test("today uses the time zone", () => {
  // 1 pm UTC on 2 Dec is just past midnight on 3 Dec in Melbourne (UTC+11)
  assert.equal(today(new Date("2026-12-02T13:30:00Z"), "Australia/Melbourne"), "2026-12-03")
})

test("times and hours as people type them", () => {
  assert.equal(parseTime("7:00"), 420)
  assert.equal(parseTime("7.30"), 450)
  assert.equal(parseTime("1530"), 930)
  assert.equal(parseTime("3pm"), 900)
  assert.equal(parseTime("12am"), 0)
  assert.equal(parseTime("25:00"), null)
  assert.equal(parseHours("7.5"), 450)
  assert.equal(parseHours("7:30"), 450)
  assert.equal(parseHours("1h 15m"), 75)
  assert.equal(parseHours("abc"), null)
  assert.equal(showHours(450), "7.5")
  assert.equal(showHours(480), "8.0")
  assert.equal(showHours(485), "8.08")
})

test("the mockup week: 0.5h overtime over 8h a day", () => {
  const days = [
    day("2026-11-30", [[7, 15.5]]),
    day("2026-12-01", [[7, 16]]),
    day("2026-12-02", [[6.5, 15]]),
    day("2026-12-03", [[7, 10], [10, 13], [13, 15]]),
    day("2026-12-04", [[6.5, 15]]),
  ]
  const r = computeWeek("HOURS", days, { ...rules, weeklyMin: null }, true)
  assert.equal(r.totalMin, 40 * 60)
  assert.equal(r.otMin, 30)
  assert.equal(r.days[1].otMin, 30)
})

test("with both limits, whichever gives more overtime wins", () => {
  const days = [
    day("2026-11-30", [[7, 15.5]]),
    day("2026-12-01", [[7, 16]]),
    day("2026-12-02", [[6.5, 15]]),
    day("2026-12-03", [[7, 15]]),
    day("2026-12-04", [[6.5, 15]]),
  ]
  const r = computeWeek("HOURS", days, rules, true)
  // 40h worked, 38h a week: 2h (more than the 0.5h by the day), taken from Friday back
  assert.equal(r.otMin, 120)
  assert.equal(r.days[4].otMin, 120)
  assert.equal(r.normalMin, 38 * 60)
})

test("weekends can be all overtime", () => {
  const days = [day("2026-12-05", [[7, 11]], 0)]
  assert.equal(computeWeek("HOURS", days, { ...rules, weekendAllOt: true }, true).otMin, 240)
  assert.equal(computeWeek("HOURS", days, rules, true).otMin, 0)
})

test("no breaks: finish minus start; past midnight", () => {
  const d = day("2026-12-01", [[22, 6]], 30)
  assert.equal(computeWeek("HOURS", [d], { dailyMin: null, weeklyMin: null, weekendAllOt: false }, false).totalMin, 480)
})

test("totals mode adds up what was typed", () => {
  const r = computeWeek(
    "TOTALS",
    [{ date: "2026-12-01", breakMin: 0, entries: [{ normalMin: 480, otMin: 30 }, { normalMin: 60 }] }],
    rules,
    true
  )
  assert.deepEqual([r.totalMin, r.normalMin, r.otMin], [570, 540, 30])
})

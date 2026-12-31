import { test } from "node:test"
import assert from "node:assert/strict"
import { computePeriod as computeWeek, mondayOf, parseHours, parseTime, periodFor, periodRange, showHours, weekRange, today, zonedToUtc, type DayIn, paidMin } from "./hours.ts"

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

test("fortnights count from the anchor; dates before it stay weekly", () => {
  const anchor = "2026-12-07" // a Monday
  assert.deepEqual(periodFor("2026-12-03", 14, anchor), { start: "2026-11-30", days: 7 }) // before: a week
  assert.deepEqual(periodFor("2026-12-07", 14, anchor), { start: "2026-12-07", days: 14 })
  assert.deepEqual(periodFor("2026-12-20", 14, anchor), { start: "2026-12-07", days: 14 })
  assert.deepEqual(periodFor("2026-12-21", 14, anchor), { start: "2026-12-21", days: 14 })
  assert.deepEqual(periodFor("2027-01-06", 14, anchor), { start: "2027-01-04", days: 14 })
  assert.deepEqual(periodFor("2026-12-20", 7, anchor), { start: "2026-12-14", days: 7 }) // weekly ignores the anchor
  assert.equal(periodRange({ start: "2026-12-21", days: 14 }), "21 Dec – 3 Jan")
})

const fortnight = () => {
  // two 40h weeks, Mon–Fri 7:00–15:30 with a 30 min break; the second Monday is a 10h day
  const days: DayIn[] = []
  for (const monday of ["2026-12-07", "2026-12-14"]) {
    for (let i = 0; i < 5; i++) {
      const date = `2026-12-${String(Number(monday.slice(8)) + i).padStart(2, "0")}`
      days.push(day(date, date === "2026-12-14" ? [[7, 17.5]] : [[7, 15.5]]))
    }
  }
  return days // 40h + 42h = 82h
}

test("fortnight: the weekly limit applies to each week on its own", () => {
  const r = computeWeek("HOURS", fortnight(), { dailyMin: null, weeklyMin: 2280, fortnightMin: null, weekendAllOt: false }, true)
  assert.equal(r.totalMin, 82 * 60)
  assert.equal(r.otMin, (2 + 4) * 60) // 40-38 and 42-38
})

test("fortnight: a fortnightly limit counts the whole fortnight", () => {
  const r = computeWeek("HOURS", fortnight(), { dailyMin: null, weeklyMin: null, fortnightMin: 4560, weekendAllOt: false }, true)
  assert.equal(r.otMin, 6 * 60) // 82-76
  assert.equal(r.days.at(-1)!.otMin, 6 * 60) // taken from the last day back
})

test("fortnight: with every limit set, the most overtime wins", () => {
  const r = computeWeek("HOURS", fortnight(), { dailyMin: 480, weeklyMin: 2280, fortnightMin: 4560, weekendAllOt: false }, true)
  // daily: 2h (the 10h Monday); weekly: 6h; fortnightly: 6h → 6h, by the week (the earlier option on a tie)
  assert.equal(r.otMin, 6 * 60)
})

test("due times convert from Melbourne time to UTC, either side of daylight saving", () => {
  // summer (AEDT, UTC+11) and winter (AEST, UTC+10)
  assert.equal(zonedToUtc("2026-12-04", 15 * 60, "Australia/Melbourne").toISOString(), "2026-12-04T04:00:00.000Z")
  assert.equal(zonedToUtc("2026-06-05", 15 * 60, "Australia/Melbourne").toISOString(), "2026-06-05T05:00:00.000Z")
  // the Friday before daylight saving ends (5 Apr 2026) and the one after
  assert.equal(zonedToUtc("2026-04-03", 9 * 60, "Australia/Melbourne").toISOString(), "2026-04-02T22:00:00.000Z")
  assert.equal(zonedToUtc("2026-04-10", 9 * 60, "Australia/Melbourne").toISOString(), "2026-04-09T23:00:00.000Z")
  assert.equal(zonedToUtc("2026-12-04", 15 * 60, "Australia/Perth").toISOString(), "2026-12-04T07:00:00.000Z")
})

test("split overtime: the first 2h of a day's overtime at 1.5×, the rest at 2×", () => {
  const rules = { dailyMin: 480, weeklyMin: null, weekendAllOt: true, split: { tier1Min: 120, sundayDouble: true } }
  const r = computeWeek(
    "HOURS",
    [
      day("2026-12-01", [[6, 18.5]]), // 12h worked: 4h over → 2h at 1.5, 2h at 2
      day("2026-12-02", [[7, 16]]), // 8.5h: 0.5h at 1.5
      day("2026-12-05", [[7, 10]], 0), // Saturday, all overtime: 3h → 2h at 1.5, 1h at 2
      day("2026-12-06", [[7, 9]], 0), // Sunday: all double time
    ],
    rules,
    true
  )
  assert.deepEqual(
    r.days.map((d) => [d.otMin / 60, d.ot15Min / 60, d.ot2Min / 60]),
    [[4, 2, 2], [0.5, 0.5, 0], [3, 2, 1], [2, 0, 2]]
  )
  assert.equal(r.ot15Min, 4.5 * 60)
  assert.equal(r.ot2Min, 5 * 60)
  assert.equal(r.normalMin + r.otMin, r.totalMin)
})

test("split overtime: Sunday is all double time even without weekend overtime", () => {
  const r = computeWeek("HOURS", [day("2026-12-06", [[7, 11]], 0)], { dailyMin: 480, weeklyMin: null, weekendAllOt: false, split: { tier1Min: 120, sundayDouble: true } }, true)
  assert.deepEqual([r.normalMin, r.ot15Min, r.ot2Min], [0, 0, 240])
})

test("split overtime in totals mode keeps what was typed", () => {
  const r = computeWeek(
    "TOTALS",
    [{ date: "2026-12-01", breakMin: 0, entries: [{ normalMin: 480, otMin: 120, ot2Min: 60 }] }],
    { dailyMin: null, weeklyMin: null, weekendAllOt: false, split: { tier1Min: 120, sundayDouble: false } },
    true
  )
  assert.deepEqual([r.totalMin, r.ot15Min, r.ot2Min, r.otMin], [660, 120, 60, 180])
})

test("public holiday hours count toward the weekly limit but aren't overtime themselves", () => {
  const days: DayIn[] = [
    { date: "2026-11-30", breakMin: 0, entries: [], holidayMin: 456 },
    ...["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].map((d) => day(d, [[6, 16]])), // 9.5h each
  ]
  const t = computeWeek("HOURS", days, rules, true)
  assert.equal(t.totalMin, 4 * 570 + 456)
  assert.equal(t.otMin, 456) // weekly: 38h + 7.6h holiday is 7.6h over (more than the daily 4 × 1.5h)
  assert.equal(t.normalMin, t.totalMin - t.otMin)
  assert.equal(t.days[0].otMin, 0) // the holiday itself stays normal
  assert.equal(t.days[0].normalMin, 456)
})

test("working on a public holiday: the holiday counts toward the daily limit", () => {
  const t = computeWeek("HOURS", [{ ...day("2026-12-25", [[7, 15]], 0), holidayMin: 456 }], { dailyMin: 480, weeklyMin: null, weekendAllOt: false }, true)
  assert.equal(t.days[0].workedMin, 480)
  assert.equal(t.days[0].otMin, 456)
  assert.equal(t.totalMin, 936)
})

test("totals mode adds holiday hours to normal", () => {
  const t = computeWeek("TOTALS", [{ date: "2026-12-25", breakMin: 0, entries: [], holidayMin: 456 }], rules, false)
  assert.equal(t.normalMin, 456)
  assert.equal(t.totalMin, 456)
  assert.equal(t.otMin, 0)
})

test("the total shown includes paid leave but not unpaid, without making overtime", () => {
  const day = (date: string) => ({ date, breakMin: 0, entries: [], holidayMin: 480 })
  const t = computeWeek("HOURS", [day("2026-12-28"), day("2027-01-01")], { dailyMin: null, weeklyMin: 960, weekendAllOt: false }, false)
  assert.equal(paidMin({ totalMin: t.totalMin, leaveMin: 3 * 480, unpaidMin: 0 }), 40 * 60)
  assert.equal(paidMin({ totalMin: t.totalMin, leaveMin: 3 * 480, unpaidMin: 480 }), 32 * 60)
  assert.equal(t.otMin, 0)
})

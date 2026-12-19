import { test } from "node:test"
import assert from "node:assert/strict"
import { guessStates, looksLikeObservance, mergeHolidays, parseIcs, statesLabel, tidyName } from "./holidays-parse.ts"

const ICS = [
  "BEGIN:VCALENDAR",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:20261103",
  "DTEND;VALUE=DATE:20261104",
  "SUMMARY:Melbourne Cup (Victoria)",
  "DESCRIPTION:Public holiday in Victoria",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:20261224",
  "DTEND;VALUE=DATE:20261227",
  "SUMMARY:Christmas shut",
  " down",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART:20261231T190000",
  "SUMMARY:New Year\\, Eve",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:20260906",
  "SUMMARY:Father's Day",
  "DESCRIPTION:Observance\\nTo hide observances, go to Google Calendar Settings",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n")

test("reads all-day events, multi-day ones and folded lines", () => {
  const ev = parseIcs(ICS)
  assert.deepEqual(
    ev.map((e) => [e.date, e.name, e.fullDay]),
    [
      ["2026-11-03", "Melbourne Cup (Victoria)", true],
      ["2026-12-24", "Christmas shutdown", true],
      ["2026-12-25", "Christmas shutdown", true],
      ["2026-12-26", "Christmas shutdown", true],
      ["2026-12-31", "New Year, Eve", false],
      ["2026-09-06", "Father's Day", true],
    ]
  )
  assert.equal(looksLikeObservance(ev[5]), true)
  assert.equal(looksLikeObservance(ev[0]), false)
})

test("works out the state from the name or description", () => {
  assert.deepEqual(guessStates("Melbourne Cup (Victoria)"), ["VIC"])
  assert.deepEqual(guessStates("Labour Day (WA)"), ["WA"])
  assert.deepEqual(guessStates("Adelaide Cup", "Public holiday in South Australia"), ["SA"])
  assert.deepEqual(guessStates("Labour Day (Queensland, Northern Territory)"), ["NT", "QLD"])
  assert.deepEqual(guessStates("Christmas Day"), [])
  assert.deepEqual(guessStates("Canberra Day (Australian Capital Territory)"), ["ACT"])
})

test("tidies the state off the name", () => {
  assert.equal(tidyName("Melbourne Cup (Victoria)"), "Melbourne Cup")
  assert.equal(tidyName("Labour Day (Queensland, Northern Territory)"), "Labour Day")
  assert.equal(tidyName("Boxing Day (substitute day)"), "Boxing Day (substitute day)")
})

test("merges the same holiday across states", () => {
  const rows = mergeHolidays([
    { date: "2026-12-25", name: "Christmas Day", states: ["VIC"], fullDay: true },
    { date: "2026-12-25", name: "Christmas Day", states: ["ACT", "NSW", "NT", "QLD", "SA", "TAS", "WA"], fullDay: true },
    { date: "2026-03-09", name: "Labour Day", states: ["VIC"], fullDay: true },
    { date: "2026-03-09", name: "Labour Day", states: ["TAS"], fullDay: true },
  ])
  assert.deepEqual(rows, [
    { date: "2026-03-09", name: "Labour Day", states: ["TAS", "VIC"], fullDay: true },
    { date: "2026-12-25", name: "Christmas Day", states: [], fullDay: true },
  ])
  assert.equal(statesLabel([]), "All states")
  assert.equal(statesLabel(["VIC", "NSW"]), "NSW, VIC")
})

test("weekend holidays move to the next business day, unless there's a substitute", async () => {
  const { shiftWeekendHolidays } = await import("./holidays-parse.ts")
  const m = (rows: [string, string, boolean?][]) => new Map(rows.map(([d, name, fullDay = true]) => [d, { name, fullDay }]))
  // Anzac Day on a Saturday in Victoria (no substitute): to Monday
  assert.deepEqual([...shiftWeekendHolidays(m([["2026-04-25", "Anzac Day"]]))], [["2026-04-27", { name: "Anzac Day (from Sat 25 Apr)", fullDay: true }]])
  // Christmas Sat, Boxing Day Sun, no substitutes: Monday and Tuesday
  const xmas = shiftWeekendHolidays(m([["2027-12-25", "Christmas Day"], ["2027-12-26", "Boxing Day"]]))
  assert.deepEqual([...xmas.keys()], ["2027-12-27", "2027-12-28"])
  // the calendar's own substitute days: nothing moves
  const subbed = m([["2027-12-25", "Christmas Day"], ["2027-12-26", "Boxing Day"], ["2027-12-27", "Christmas Day (substitute day)"], ["2027-12-28", "Boxing Day (substitute day)"]])
  assert.equal(shiftWeekendHolidays(subbed).size, 0)
  // Monday already a holiday: moves on to Tuesday; part days and weekday holidays stay put
  assert.deepEqual([...shiftWeekendHolidays(m([["2026-06-06", "Local Show"], ["2026-06-08", "King's Birthday"]])).keys()], ["2026-06-09"])
  assert.equal(shiftWeekendHolidays(m([["2026-12-26", "Christmas Eve", false], ["2026-12-23", "Wednesday thing"]])).size, 0)
})

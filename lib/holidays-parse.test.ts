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

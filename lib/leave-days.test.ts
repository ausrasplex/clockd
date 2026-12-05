import { test } from "node:test"
import assert from "node:assert/strict"
import { cleanLeaveDays, leaveDays, leaveTotal } from "./leave-days.ts"

test("weekdays only by default", () => {
  const d = leaveDays("2026-12-10", "2026-12-15", 456) // Thu to Tue
  assert.deepEqual(d.map((x) => x.date), ["2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15"])
  assert.equal(leaveTotal(d), 4 * 456)
  assert.equal(leaveDays("2026-12-12", "2026-12-13", 456).length, 0)
  assert.equal(leaveDays("2026-12-12", "2026-12-13", 456, true).length, 2)
})

test("form days are checked", () => {
  assert.deepEqual(cleanLeaveDays([{ date: "2026-12-11", min: 240 }, { date: "2026-12-10", min: 456 }, { date: "2026-12-20", min: 456 }, { date: "2026-12-10", min: 60 }], "2026-12-10", "2026-12-15"), [
    { date: "2026-12-10", min: 456 },
    { date: "2026-12-11", min: 240 },
  ])
  assert.equal(typeof cleanLeaveDays([{ date: "2026-12-10", min: 0 }], "2026-12-10", "2026-12-10"), "string")
  assert.equal(typeof cleanLeaveDays([{ date: "2026-12-10", min: 2000 }], "2026-12-10", "2026-12-10"), "string")
})

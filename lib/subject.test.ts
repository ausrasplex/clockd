import { test } from "node:test"
import assert from "node:assert/strict"
import { DEFAULT_SUBJECT, subjectLine, unknownPlaceholders } from "./subject.ts"

const v = { name: "Sam Taylor", firstName: "Sam", ending: "w/e 6 Dec 2026", total: "40.0h", company: "Acme" }

test("the default subject matches the old one", () => {
  assert.equal(subjectLine("", v), "Timesheet · Sam Taylor · w/e 6 Dec 2026 · 40.0h")
  assert.equal(subjectLine(DEFAULT_SUBJECT, v), subjectLine("  ", v))
})

test("custom subjects fill placeholders and keep unknown ones", () => {
  assert.equal(subjectLine("{company} timesheet – {firstName} ({total})", v), "Acme timesheet – Sam (40.0h)")
  assert.equal(subjectLine("Hours {nme}", v), "Hours {nme}")
  assert.deepEqual(unknownPlaceholders("{name} {nme} {total} {nme}", Object.keys(v)), ["nme"])
})

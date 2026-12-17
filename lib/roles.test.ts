import { test } from "node:test"
import assert from "node:assert/strict"
import { ALL_PERMS, allows, anyAdminArea, cleanPerms, permsLine, rank, within } from "./roles.ts"

test("levels include the ones below them", () => {
  const p = { workwear: "items", leave: "view" }
  assert.equal(allows(p, "workwear", "view"), true)
  assert.equal(allows(p, "workwear", "manage"), true)
  assert.equal(allows(p, "workwear", "items"), true)
  assert.equal(allows(p, "leave", "view"), true)
  assert.equal(allows(p, "leave", "manage"), false)
  assert.equal(allows(p, "timesheets"), false)
  assert.equal(allows(p, "leave"), true)
})

test("single-level areas", () => {
  assert.equal(allows({ jobs: "manage" }, "jobs"), true)
  assert.equal(allows({ jobs: "manage" }, "jobs", "manage"), true)
  assert.equal(allows({}, "jobs", "manage"), false)
  // a level an area doesn't have is never reached
  assert.equal(allows({ jobs: "manage" }, "jobs", "items"), false)
})

test("cleanPerms keeps only real areas and levels", () => {
  assert.deepEqual(cleanPerms({ timesheets: "manage", leave: "nope", hacker: "manage", jobs: 1 }), { timesheets: "manage" })
  assert.deepEqual(cleanPerms(null), {})
  assert.deepEqual(cleanPerms("x"), {})
})

test("admins have the top of everything", () => {
  assert.equal(rank(ALL_PERMS, "workwear"), 3)
  assert.equal(allows(ALL_PERMS, "emails", "manage"), true)
  assert.equal(anyAdminArea(ALL_PERMS), true)
  assert.equal(anyAdminArea({}), false)
})

test("within: can't hand out more than you have", () => {
  assert.equal(within({ leave: "view" }, { leave: "manage", people: "manage" }), true)
  assert.equal(within({ leave: "manage" }, { leave: "view", people: "manage" }), false)
  assert.equal(within({ settings: "manage" }, { people: "manage" }), false)
  assert.equal(within({}, {}), true)
  assert.equal(within(ALL_PERMS, ALL_PERMS), true)
})

test("permsLine", () => {
  assert.equal(permsLine({}), "Nothing beyond a worker")
  assert.equal(permsLine({ timesheets: "view", jobs: "manage", workwear: "items" }), "Timesheets (view), Workwear (+items), Jobs & Sites")
})

import { test } from "node:test"
import assert from "node:assert/strict"
import { nameKey, splitJobLabel, titleCase } from "./names.ts"

test("titleCase capitalises every word and keeps existing capitals", () => {
  assert.equal(titleCase("st vincents hospital"), "St Vincents Hospital")
  assert.equal(titleCase("  sam   taylor "), "Sam Taylor")
  assert.equal(titleCase("ronald McDonald house"), "Ronald McDonald House")
  assert.equal(titleCase("j-2214 18 collins st fit-out"), "J-2214 18 Collins St Fit-Out")
  assert.equal(titleCase("st vincent's"), "St Vincent's")
  assert.equal(titleCase("liam o'brien"), "Liam O'Brien")
  assert.equal(titleCase("ACME pty ltd"), "ACME Pty Ltd")
  assert.equal(titleCase("émile zola"), "Émile Zola")
})

test("job labels split into a number and a name", () => {
  assert.deepEqual(splitJobLabel("j-2214 · 18 collins st"), { code: "J-2214", name: "18 Collins St" })
  assert.deepEqual(splitJobLabel("J2231 docklands switchroom"), { code: "J2231", name: "Docklands Switchroom" })
  assert.deepEqual(splitJobLabel("st vincents hospital"), { code: "", name: "St Vincents Hospital" })
  assert.deepEqual(splitJobLabel("18 collins st"), { code: "", name: "18 Collins St" })
  assert.equal(nameKey("St Vincent's  Hospital"), nameKey("st vincents hospital"))
})

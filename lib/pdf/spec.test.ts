import { test } from "node:test"
import assert from "node:assert/strict"
import { checkLayout, layoutJsonSchema } from "./spec.ts"

test("a broken layout is refused with plain-words problems", () => {
  const r = checkLayout({ format: "clockd-pdf-layout", version: 1, name: "x", blocks: [{ type: "table", columns: [{ field: "nope" }] }] })
  assert.equal(r.ok, false)
  if (!r.ok) assert.match(r.problems[0], /blocks\.0\.columns\.0\.field/)
})

test("the JSON Schema can be made", () => {
  const s = layoutJsonSchema()
  assert.ok(JSON.stringify(s).length > 1000)
})

test("every built-in layout passes the same checks as an imported one", async () => {
  const { BUILT_INS } = await import("./builtins.ts")
  for (const [key, spec] of Object.entries(BUILT_INS)) {
    const r = checkLayout(spec)
    assert.ok(r.ok, `${key}: ${r.ok ? "" : r.problems.join("; ")}`)
  }
})

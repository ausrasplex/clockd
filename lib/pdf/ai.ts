import "server-only"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { BUILT_INS } from "./builtins"
import { layoutJsonSchema } from "./spec"

/**
 * What "Copy AI Instructions" copies: the layout guide (docs/pdf-layouts.md, the same one people read), the exact
 * JSON Schema, and a full example, with a request to reply with only the JSON.
 */
export async function aiInstructions() {
  let guide = ""
  try {
    guide = await readFile(path.join(process.cwd(), "docs/pdf-layouts.md"), "utf8")
  } catch {
    guide = "(The guide couldn't be read; the JSON Schema below has every rule.)"
  }
  return [
    "You're writing a PDF layout for Clock'd, a timesheet app. A layout is a JSON file; the guide, the exact JSON Schema and an example follow.",
    "Reply with only the layout JSON (no explanation, no code fences), so it can be pasted straight into Clock'd's Import. Give it a clear name and a one-line description.",
    "",
    "=== GUIDE ===",
    guide,
    "=== JSON SCHEMA ===",
    JSON.stringify(layoutJsonSchema()),
    "",
    "=== EXAMPLE (the built-in Classic form) ===",
    JSON.stringify(BUILT_INS.form, null, 2),
    "",
    "=== WHAT I WANT ===",
    "(Describe the layout here, or attach a photo of a paper timesheet.)",
  ].join("\n")
}

import { test } from "node:test"
import assert from "node:assert/strict"
import { brandOf, DEFAULT_BRAND, fillBody, fillLine, templatesOf, textOf, TEMPLATES, unknownIn } from "./email-templates.ts"
import { lookOf, noticeEmail, textOn } from "./email-layout.ts"

test("paragraphs with an empty placeholder are left out; line breaks are kept", () => {
  const body = "Hi {firstName},\n\nReason: {reason}\n\nLine one\nLine two"
  assert.deepEqual(fillBody(body, { firstName: "Sam", reason: "" }), [["Hi Sam,"], ["Line one", "Line two"]])
  assert.deepEqual(fillBody(body, { firstName: "Sam", reason: "Late" }), [["Hi Sam,"], ["Reason: Late"], ["Line one", "Line two"]])
})

test("unknown placeholders stay as typed and are reported", () => {
  assert.equal(fillLine("Hi {nmae}  there", { name: "Sam" }), "Hi {nmae} there")
  assert.deepEqual(unknownIn({ subject: "{name} {nmae}", body: "{app}" }, ["name", "app"]), ["nmae"])
})

test("saved text overrides the built-in; blank fields fall back (except the optional payroll message)", () => {
  const saved = templatesOf({ invite: { subject: "Welcome to {app}", heading: "  ", junk: "x" }, nope: { subject: "x" }, timesheet: { body: "" } })
  assert.deepEqual(Object.keys(saved).sort(), ["invite", "timesheet"])
  const t = textOf("invite", saved)
  assert.equal(t.subject, "Welcome to {app}")
  assert.equal(t.heading, TEMPLATES.find((x) => x.key === "invite")!.defaults.heading)
  assert.equal(textOf("timesheet", saved).body, "")
})

test("a broken saved brand comes back as defaults", () => {
  assert.deepEqual(brandOf({ look: "weird", accent: "red", header: "logo", footer: 5, corners: "x", font: "comic", alignButton: "right", background: "#12" }), { ...DEFAULT_BRAND, header: "logo" })
  assert.equal(brandOf({ accent: "#FFAA00" }).accent, "#ffaa00")
})

test("text on the brand colour stays readable", () => {
  assert.equal(textOn("#2b2849"), "#ffffff")
  assert.equal(textOn("#e8fb4f"), "#1f1c3b")
  const logo = { src: "x", width: 36, height: 36, round: true }
  const look = lookOf(brandOf({ look: "company", tiles: "tint" }), { name: "Acme Electrical", color: "#ffd400" }, { clockd: logo, company: null })
  assert.equal(look.name, "Acme Electrical")
  assert.equal(look.onAccent, "#1f1c3b")
  assert.equal(look.logo, null)
})

test("every built-in short email renders with its sample values and no leftover placeholders", () => {
  const logo = { src: "cid:brand-logo", width: 36, height: 36, round: true }
  const look = lookOf(brandOf({}), { name: "", color: "#2f86e6" }, { clockd: logo, company: null })
  for (const t of TEMPLATES.filter((x) => x.key !== "timesheet" && x.key !== "claim")) {
    const m = noticeEmail(look, t.defaults, { app: "Clock'd", company: "Acme", ...t.sample }, { href: "https://x" })
    assert.doesNotMatch(m.subject + m.html + m.text, /\{\w+\}/, t.key)
    assert.ok(m.subject, t.key)
  }
})

test("layout options: corners, buttons, background, font and centring reach the HTML", () => {
  const logo = { src: "cid:brand-logo", width: 36, height: 36, round: true }
  const def = TEMPLATES.find((x) => x.key === "invite")!
  const render = (b: object) =>
    noticeEmail(lookOf(brandOf(b), { name: "", color: "#2f86e6" }, { clockd: logo, company: null }), def.defaults, { app: "Clock'd", company: "Acme", ...def.sample }, { href: "https://x" }).html

  const plain = render({})
  assert.match(plain, /border-radius:24px/)
  assert.match(plain, /border-radius:999px/)
  assert.doesNotMatch(plain, /text-align:center/)

  const custom = render({ corners: "square", button: "square", buttonFill: "outline", accent: "#0f6b5c", background: "#1f1c3b", font: "georgia", alignHeader: "center", alignHeading: "center", alignContent: "center", alignButton: "center" })
  assert.match(custom, /border-radius:0px;padding:24px/)
  assert.match(custom, /border:2px solid #0f6b5c;color:#0f6b5c;/)
  assert.match(custom, /background:#1f1c3b/)
  assert.match(custom, /font-family:Georgia/)
  assert.match(custom, /color:#ffffff;">Clock&#39;d</) // the header name turns white on a dark background
  assert.match(custom, /<td align="center" style="padding:0 0 18px;">/)
  assert.equal((custom.match(/text-align:center/g) ?? []).length, 1 + 3 + 1) // heading, three paragraphs, button row
})

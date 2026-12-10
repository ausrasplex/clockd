"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { Loader2, RotateCcw, Send } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Pick } from "@/components/ui/pick"
import { Panel } from "@/components/shell/page-header"
import {
  COMMON_PLACEHOLDERS,
  FIELD_LABEL,
  FONTS,
  type FontKey,
  TEMPLATES,
  textOf,
  unknownIn,
  type EmailBrand,
  type TemplateField,
  type TemplateKey,
  type TemplateText,
} from "@/lib/email-templates"
import { previewTemplate, resetEmailTemplate, saveEmailBrand, saveEmailTemplate, sendTemplateTest } from "./actions"
import type { AdminState } from "../actions"

type Props = {
  brand: EmailBrand
  saved: Partial<Record<TemplateKey, TemplateText>>
  timesheetSubject: string
  timesheetPlaceholders: string[]
  company: { name: string; color: string; hasLogo: boolean }
  mailReady: boolean
}

function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { v: T; label: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-full bg-surface2 p-1">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn("min-h-9 flex-1 rounded-full px-3 text-[13px] font-bold whitespace-nowrap text-muted-foreground", value === o.v && "bg-surface text-ink shadow-sm")}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
      {label}
      {children}
      {hint ? <span className="font-medium text-muted-foreground">{hint}</span> : null}
    </label>
  )
}

function useRun() {
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<AdminState>, after?: () => void) =>
    start(async () => {
      const res = await fn()
      if (res?.error) toast.error(res.error)
      else if (res?.ok) {
        toast.success(res.ok)
        after?.()
      }
    })
  return [pending, run] as const
}

/** The current text of a template as the page first shows it. */
function initialText(key: TemplateKey, saved: Props["saved"], timesheetSubject: string): TemplateText {
  const t = textOf(key, saved)
  if (key === "timesheet" && timesheetSubject.trim()) t.subject = timesheetSubject
  return t
}

export function EmailStudio(p: Props) {
  // ---------- brand ----------
  const [brand, setBrand] = useState<EmailBrand>(p.brand)
  const [savedBrand, setSavedBrand] = useState(JSON.stringify(p.brand))
  const brandDirty = JSON.stringify(brand) !== savedBrand
  const set = <K extends keyof EmailBrand>(k: K, v: EmailBrand[K]) => setBrand((b) => ({ ...b, [k]: v }))
  const [brandPending, runBrand] = useRun()
  const defaultAccent = brand.look === "company" ? p.company.color : "#2b2849"

  // ---------- templates ----------
  const [key, setKey] = useState<TemplateKey>("timesheet")
  const def = TEMPLATES.find((t) => t.key === key)!
  const [edited, setEdited] = useState<Set<TemplateKey>>(() => new Set([...(Object.keys(p.saved) as TemplateKey[]), ...(p.timesheetSubject.trim() ? (["timesheet"] as const) : [])]))
  const [texts, setTexts] = useState<Partial<Record<TemplateKey, TemplateText>>>({})
  const [baseline, setBaseline] = useState<Partial<Record<TemplateKey, string>>>({})
  const text = texts[key] ?? initialText(key, p.saved, p.timesheetSubject)
  const base = baseline[key] ?? JSON.stringify(initialText(key, p.saved, p.timesheetSubject))
  const dirty = JSON.stringify(text) !== base
  const setField = (f: TemplateField, v: string) => setTexts((all) => ({ ...all, [key]: { ...text, [f]: v } }))
  const [tplPending, runTpl] = useRun()

  const known = [...COMMON_PLACEHOLDERS, ...(key === "timesheet" ? p.timesheetPlaceholders : Object.keys(def.sample))]
  const chips = key === "timesheet" ? ["name", "firstName", "ending", "range", "total", "overtime", "ref", ...COMMON_PLACEHOLDERS] : [...Object.keys(def.sample), ...COMMON_PLACEHOLDERS]
  const bad = unknownIn(text, known)
  const fields = Object.keys(def.defaults) as TemplateField[]

  // the field placeholders go into: the last one used
  const lastField = useRef<TemplateField>(fields.includes("body") ? "body" : "subject")
  const els = useRef<Partial<Record<TemplateField, HTMLInputElement | HTMLTextAreaElement | null>>>({})
  const insert = (ph: string) => {
    const f = fields.includes(lastField.current) ? lastField.current : fields[0]
    const el = els.current[f]
    const cur = text[f] ?? ""
    const at = el && el.selectionStart != null && document.activeElement === el ? el.selectionStart : cur.length
    const tok = `{${ph}}`
    setField(f, cur.slice(0, at) + tok + cur.slice(at))
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(at + tok.length, at + tok.length)
    })
  }

  // ---------- preview ----------
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null)
  const [shown, setShown] = useState("")
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(560)
  const job = JSON.stringify({ key, text, brand })
  const loading = shown !== job
  useEffect(() => {
    let live = true
    const t = setTimeout(async () => {
      const res = await previewTemplate(key, text, brand).catch(() => null)
      if (!live) return
      if (res) setPreview(res)
      setShown(job)
    }, 350)
    return () => {
      live = false
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- job is the serialised inputs
  }, [job])
  const fit = () => {
    const doc = frame.current?.contentDocument
    if (doc?.body) setHeight(Math.max(320, doc.documentElement.scrollHeight + 4))
  }

  const groups = [...new Set(TEMPLATES.map((t) => t.group))]

  return (
    <>
      <Panel
        title="Look and Layout"
        action={
          brandDirty ? (
            <span className="rounded-full bg-a2 px-2.5 py-1 text-[11px] font-extrabold text-on-a">Not saved</span>
          ) : null
        }
      >
        <p className="text-[13px] leading-normal text-muted-foreground">
          Every email shares this: the header, the colour of the band and buttons, and a footer line. The preview below follows it as you change it.
        </p>
        <Field label="Branding">
          <Seg
            label="Branding"
            value={brand.look}
            onChange={(v) => set("look", v)}
            options={[
              { v: "clockd", label: "Clock'd" },
              { v: "company", label: "Your company" },
            ]}
          />
        </Field>
        {brand.look === "company" ? (
          <p className="rounded-xl bg-surface2 p-3 text-[13px] leading-normal font-medium">
            Uses the company name{p.company.name ? <b> {p.company.name}</b> : null}, colour
            <span className="mx-1 inline-block size-3 rounded-full align-middle" style={{ background: p.company.color }} />
            and {p.company.hasLogo ? "logo" : <span className="text-danger">logo (none yet)</span>} from{" "}
            <a href="/admin/layouts" className="font-bold underline">
              PDF Layouts
            </a>
            , so PDFs and emails match.
          </p>
        ) : null}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Name in the header" hint="Also {app} in the text.">
            <Input value={brand.name} onChange={(e) => set("name", e.target.value)} maxLength={60} placeholder={brand.look === "company" ? p.company.name || "Clock'd" : "Clock'd"} />
          </Field>
          <Field label="Sender name" hint="What people see in their inbox.">
            <Input value={brand.fromName} onChange={(e) => set("fromName", e.target.value)} maxLength={60} placeholder={brand.name || (brand.look === "company" ? p.company.name || "Clock'd" : "Clock'd")} />
          </Field>
        </div>
        <Field label="Header">
          <Seg
            label="Header"
            value={brand.header}
            onChange={(v) => set("header", v)}
            options={[
              { v: "both", label: "Logo and name" },
              { v: "logo", label: "Logo only" },
              { v: "name", label: "Name only" },
            ]}
          />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Colour" hint="The band at the top of timesheets and claims, and the buttons.">
            <span className="flex h-12 items-center gap-2 rounded-md border border-line bg-surface2 px-2">
              <input
                type="color"
                aria-label="Email colour"
                value={brand.accent || defaultAccent}
                onChange={(e) => set("accent", e.target.value)}
                className="h-8 w-10 cursor-pointer border-0 bg-transparent p-0"
              />
              <span className="flex-1 font-mono text-sm font-medium text-muted-foreground">{brand.accent || `${defaultAccent} (default)`}</span>
              {brand.accent ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => set("accent", "")}>
                  Default
                </Button>
              ) : null}
            </span>
          </Field>
          <Field label="Number tiles">
            <Seg
              label="Number tiles"
              value={brand.tiles}
              onChange={(v) => set("tiles", v)}
              options={[
                { v: "soft", label: "Soft pastels" },
                { v: "tint", label: "Tints of the colour" },
              ]}
            />
          </Field>
        </div>
        <Field label="Footer (optional)" hint="Under every email. {company} and {app} work here.">
          <Input value={brand.footer} onChange={(e) => set("footer", e.target.value)} maxLength={300} placeholder="Acme Electrical Pty Ltd · ABN 12 345 678 901 · 03 9000 0000" />
        </Field>
        <h3 className="pt-2 text-sm font-extrabold">Shape and style</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Corners" hint="The cards, the coloured band and the number tiles.">
            <Seg
              label="Corners"
              value={brand.corners}
              onChange={(v) => set("corners", v)}
              options={[
                { v: "round", label: "Round" },
                { v: "soft", label: "Slight" },
                { v: "square", label: "Square" },
              ]}
            />
          </Field>
          <Field label="Font" hint="Falls back to a similar font where it isn't installed.">
            <Pick aria-label="Font" value={brand.font} onValueChange={(v) => set("font", v as FontKey)} options={(Object.keys(FONTS) as FontKey[]).map((k) => ({ value: k, label: FONTS[k].label }))} />
          </Field>
          <Field label="Button shape">
            <Seg
              label="Button shape"
              value={brand.button}
              onChange={(v) => set("button", v)}
              options={[
                { v: "pill", label: "Pill" },
                { v: "rounded", label: "Rounded" },
                { v: "square", label: "Square" },
              ]}
            />
          </Field>
          <Field label="Button style">
            <Seg
              label="Button style"
              value={brand.buttonFill}
              onChange={(v) => set("buttonFill", v)}
              options={[
                { v: "solid", label: "Filled" },
                { v: "outline", label: "Outline" },
              ]}
            />
          </Field>
          <Field label="Background" hint="Behind the cards. The header name and footer switch to white on dark colours.">
            <span className="flex h-12 items-center gap-2 rounded-md border border-line bg-surface2 px-2">
              <input
                type="color"
                aria-label="Email background colour"
                value={brand.background || "#f1f1f4"}
                onChange={(e) => set("background", e.target.value)}
                className="h-8 w-10 cursor-pointer border-0 bg-transparent p-0"
              />
              <span className="flex-1 font-mono text-sm font-medium text-muted-foreground">{brand.background || "#f1f1f4 (default)"}</span>
              {brand.background ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => set("background", "")}>
                  Default
                </Button>
              ) : null}
            </span>
          </Field>
        </div>
        <h3 className="pt-2 text-sm font-extrabold">Centring</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(
            [
              ["alignHeader", "Logo and name", "The header at the top."],
              ["alignHeading", "Headings", "Each email's heading, and the coloured band on timesheets and claims."],
              ["alignContent", "Message", "The paragraphs you write. Tables always stay lined up on the left."],
            ] as const
          ).map(([k, label, hint]) => (
            <Field key={k} label={label} hint={hint}>
              <Seg
                label={label}
                value={brand[k]}
                onChange={(v) => set(k, v)}
                options={[
                  { v: "left", label: "Left" },
                  { v: "center", label: "Centre" },
                ]}
              />
            </Field>
          ))}
          <Field label="Buttons" hint="As built: centred on timesheets, on the left elsewhere.">
            <Seg
              label="Buttons"
              value={brand.alignButton}
              onChange={(v) => set("alignButton", v)}
              options={[
                { v: "auto", label: "As built" },
                { v: "left", label: "Left" },
                { v: "center", label: "Centre" },
              ]}
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={!brandDirty || brandPending} onClick={() => runBrand(() => saveEmailBrand(brand), () => setSavedBrand(JSON.stringify(brand)))}>
            {brandPending ? <Loader2 className="animate-spin" /> : null}
            Save Look
          </Button>
          {brandDirty ? (
            <Button type="button" variant="ghost" onClick={() => setBrand(JSON.parse(savedBrand))}>
              Undo Changes
            </Button>
          ) : null}
        </div>
      </Panel>

      <Panel title="Emails">
        <Field label="Email">
          <Pick
            aria-label="Email"
            value={key}
            onValueChange={(v) => setKey(v as TemplateKey)}
            options={groups.flatMap((g) => TEMPLATES.filter((t) => t.group === g).map((t) => ({ value: t.key, label: t.title, hint: edited.has(t.key) ? "Edited" : undefined, group: g })))}
          />
        </Field>
        <p className="-mt-1 text-xs font-medium text-muted-foreground">Sent when: {def.when}</p>

        <div className="grid grid-cols-1 gap-5 desk:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            {fields.map((f) =>
              f === "body" ? (
                <Field
                  key={f}
                  label={key === "timesheet" || key === "claim" ? "Message (optional)" : FIELD_LABEL.body}
                  hint={
                    key === "timesheet" || key === "claim"
                      ? "Shown above the details. Leave empty for none."
                      : "A blank line starts a new paragraph. A paragraph whose placeholder is empty is left out."
                  }
                >
                  <Textarea
                    ref={(el) => {
                      els.current.body = el
                    }}
                    rows={key === "timesheet" || key === "claim" ? 3 : 7}
                    value={text.body ?? ""}
                    onFocus={() => (lastField.current = "body")}
                    onChange={(e) => setField("body", e.target.value)}
                    maxLength={4000}
                    placeholder={key === "timesheet" ? "e.g. Approved by the site supervisor. Please process by Tuesday." : undefined}
                  />
                </Field>
              ) : (
                <Field key={f} label={FIELD_LABEL[f]} hint={f === "subject" && (key === "timesheet" || key === "claim") ? "[AMENDED], [PLEASE IGNORE] or [CORRECTED] is added at the front when it applies." : undefined}>
                  <Input
                    ref={(el) => {
                      els.current[f] = el
                    }}
                    value={text[f] ?? ""}
                    onFocus={() => (lastField.current = f)}
                    onChange={(e) => setField(f, e.target.value)}
                    maxLength={f === "button" ? 60 : 200}
                    placeholder={def.defaults[f]}
                  />
                </Field>
              )
            )}
            <div className="flex flex-col gap-1.5 text-xs font-bold">
              Placeholders
              <div className="flex flex-wrap gap-1">
                {chips.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insert(k)}
                    className="rounded-full bg-surface2 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-muted-foreground hover:text-ink"
                  >
                    {`{${k}}`}
                  </button>
                ))}
              </div>
              <span className="font-medium text-muted-foreground">
                Tap one to add it where the cursor is.{key === "timesheet" ? " Every PDF layout placeholder works too (docs/pdf-layouts.md)." : ""}
              </span>
            </div>
            {bad.length ? <p className="text-xs font-semibold text-danger">Not a placeholder here: {bad.map((b) => `{${b}}`).join(", ")}. It&apos;ll show as typed.</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={!dirty || tplPending}
                onClick={() =>
                  runTpl(
                    () => saveEmailTemplate(key, text),
                    () => {
                      setBaseline((b) => ({ ...b, [key]: JSON.stringify(text) }))
                      setEdited((e) => new Set(e).add(key))
                    }
                  )
                }
              >
                {tplPending ? <Loader2 className="animate-spin" /> : null}
                Save Email
              </Button>
              <Button type="button" variant="outline" disabled={tplPending || !p.mailReady} title={p.mailReady ? undefined : "Set up the mail server in Settings first"} onClick={() => runTpl(() => sendTemplateTest(key, text))}>
                <Send />
                Send Test to Me
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={tplPending}
                onClick={() => {
                  if (!window.confirm(`Put ${def.title} back to the built-in text?`)) return
                  runTpl(
                    () => resetEmailTemplate(key),
                    () => {
                      const d = { ...def.defaults }
                      setTexts((all) => ({ ...all, [key]: d }))
                      setBaseline((b) => ({ ...b, [key]: JSON.stringify(d) }))
                      setEdited((e) => {
                        const n = new Set(e)
                        n.delete(key)
                        return n
                      })
                    }
                  )
                }}
              >
                <RotateCcw />
                Built-in Text
              </Button>
            </div>
            {dirty ? <p className="text-xs font-bold text-muted-foreground">Not saved yet. The test uses what&apos;s typed and the saved look.</p> : null}
          </div>

          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center gap-2 rounded-xl bg-surface2 px-3.5 py-2.5 text-[13px]">
              <span className="font-bold text-muted-foreground">Subject</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{preview?.subject ?? ""}</span>
              {loading ? <Loader2 className="size-4 flex-none animate-spin text-muted-foreground" /> : null}
            </div>
            <div className="overflow-hidden rounded-2xl border border-line bg-[#f1f1f4]">
              {preview ? (
                <iframe ref={frame} title="Email preview" srcDoc={preview.html} sandbox="allow-same-origin" onLoad={fit} style={{ height }} className="block w-full border-0" />
              ) : (
                <div className="flex h-80 items-center justify-center text-muted-foreground">
                  <Loader2 className="animate-spin" />
                </div>
              )}
            </div>
            <p className="text-xs font-medium text-muted-foreground">Sample details: made-up people, hours and receipts.</p>
          </div>
        </div>
      </Panel>
    </>
  )
}

"use client"

import { useActionState, useRef, useState } from "react"
import { Camera, FileUp, Loader2, ScanText, Trash2 } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Pick } from "@/components/ui/pick"
import { FormError } from "@/components/auth-card"
import { SubmitButton } from "@/components/submit-button"
import { deleteReceipt, saveReceipt, type ReceiptState } from "./actions"

export type Card = { id: string; name: string; last4: string; holder: string }
type Values = { store: string; date: string; total: string; gst: string; abn: string; category: string; paidWith: string; cardId: string; job: string; note: string }
type Field = "store" | "date" | "total" | "gst" | "abn"

const READABLE: Field[] = ["store", "date", "total", "gst", "abn"]
const PAID = [
  { v: "CASH", label: "Cash" },
  { v: "PERSONAL_CARD", label: "Personal Card" },
  { v: "BUSINESS_CARD", label: "Business Card" },
]

/**
 * Add or change a receipt. A new one starts with the photo: it's uploaded, read on the server, and the details it
 * found are filled in and marked "read" until the person changes or confirms them.
 *
 * Every field sits in a one-column stack or a grid whose cells may shrink (min-w-0), so nothing overlaps on a phone,
 * date inputs included (iOS gives them a wide minimum otherwise). Under 380px the date, total, GST and ABN stack.
 */
export function ReceiptForm({
  receiptId,
  initial,
  initialRead = [],
  fileUrl,
  isPdf,
  categories,
  cards,
  jobs,
  reading,
  admin,
}: {
  receiptId: string | null
  initial: Values
  initialRead?: string[]
  fileUrl?: string
  isPdf?: boolean
  categories: string[]
  cards: Card[]
  jobs: string[]
  reading: boolean
  admin?: boolean
}) {
  const [state, run] = useActionState(saveReceipt.bind(null, receiptId), undefined as ReceiptState)
  const [v, setV] = useState<Values>(initial)
  const [read, setRead] = useState<Set<string>>(new Set(initialRead))
  const [upload, setUpload] = useState<{ id: string; mime: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [upError, setUpError] = useState<string | null>(null)
  // a job or site that isn't on the list is typed in (it joins the list when saved)
  const [typingJob, setTypingJob] = useState(!!initial.job && !jobs.includes(initial.job))
  const camera = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)

  const set = (k: keyof Values, val: string) => {
    setV((x) => ({ ...x, [k]: val }))
    if (read.has(k)) setRead((r) => new Set([...r].filter((f) => f !== k)))
  }

  async function take(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setUpError(null)
    try {
      const body = new FormData()
      body.set("file", file)
      const res = await fetch("/api/receipts/read", { method: "POST", body })
      // something in front of Clock'd (a proxy or tunnel) can answer with its own page instead
      const json = await res.json().catch(() => {
        throw new Error(
          res.status === 413
            ? "That file is too big for the server to accept. Try a smaller photo, or ask your admin to raise the upload limit."
            : `The server didn't answer properly (error ${res.status}). Try again in a moment, or fill the details in by hand.`
        )
      })
      if (!res.ok) throw new Error(json.error ?? "Couldn't take that file.")
      setUpload(json.upload)
      const vals = json.values as Partial<Values>
      setV((x) => ({ ...x, ...vals, ...(json.cardId ? { paidWith: "BUSINESS_CARD", cardId: json.cardId } : {}) }))
      setRead(new Set(json.read as string[]))
    } catch (e) {
      setUpError(e instanceof Error ? e.message : "Couldn't take that file.")
    } finally {
      setBusy(false)
      if (camera.current) camera.current.value = ""
      if (picker.current) picker.current.value = ""
    }
  }

  const preview = upload ? `/api/receipts/upload/${upload.id}` : fileUrl
  const previewPdf = upload ? upload.mime === "application/pdf" : isPdf
  const hasFile = !!preview
  const readCount = READABLE.filter((k) => read.has(k)).length
  const total = Number(v.total.replace(/[$,\s]/g, ""))

  const fieldCls = (k: Field) => (read.has(k) ? "border-2 border-a1 bg-[color-mix(in_srgb,var(--a1)_16%,var(--surface))]" : "")
  const tag = (k: Field) => (read.has(k) ? <span className="font-semibold text-[color-mix(in_srgb,var(--a1)_55%,var(--ink))]">· read</span> : null)

  return (
    <form action={run} className="flex flex-col gap-4">
      <input type="hidden" name="upload" value={upload?.id ?? ""} />
      <input type="hidden" name="readFields" value={[...read].join(",")} />
      {admin ? <input type="hidden" name="back" value="admin" /> : null}
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => take(e.target.files?.[0])} />
      <input ref={picker} type="file" accept="image/*,application/pdf" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => take(e.target.files?.[0])} />

      <section className="flex flex-col gap-3 rounded-3xl bg-hero p-4 text-hero-ink sm:flex-row sm:items-center">
        {hasFile ? (
          <a href={preview} target="_blank" rel="noopener" className="block h-40 w-28 flex-none self-center overflow-hidden rounded-md bg-white sm:self-auto" aria-label="Open the receipt">
            {previewPdf ? (
              <span className="flex h-full flex-col items-center justify-center gap-1 text-sm font-bold text-ink">
                <FileUp className="size-6" />
                PDF
              </span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- the receipt itself, from our own API
              <img src={preview} alt="The receipt" className="size-full object-cover object-top" />
            )}
          </a>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <p className="text-xs font-bold tracking-[0.08em] text-a1 uppercase">{busy ? "Reading the receipt" : hasFile ? "Receipt" : "Start with the receipt"}</p>
          <p className="text-[15px] leading-snug font-bold">
            {busy
              ? "Reading what it can…"
              : upload && reading
                ? readCount
                  ? `Read ${readCount} of 5 details. Check the highlighted ones.`
                  : "Couldn't read this one. Fill in the details below."
                : hasFile
                  ? "Take it again to replace the photo."
                  : reading
                    ? "Take a photo and the details fill themselves in. You check them before saving."
                    : "Take a photo, or choose a photo or PDF."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="border-0 bg-white text-ink hover:bg-white/90" disabled={busy} onClick={() => camera.current?.click()}>
              {busy ? <Loader2 className="animate-spin" /> : <Camera />}
              {hasFile ? "Retake" : "Take Photo"}
            </Button>
            <Button type="button" variant="outline" className="border-hero-muted bg-transparent text-hero-ink hover:bg-white/10" disabled={busy} onClick={() => picker.current?.click()}>
              <FileUp />
              Choose File
            </Button>
          </div>
          {upError ? <p className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] font-semibold text-danger">{upError}</p> : null}
        </div>
      </section>

      <FormError message={state?.error} />

      <section className="flex flex-col gap-3.5 rounded-3xl bg-surface p-4">
        <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
          <span className="flex justify-between gap-2">
            <span>Store {tag("store")}</span>
            {readCount ? (
              <span className="flex items-center gap-1 font-semibold text-muted-foreground">
                <ScanText className="size-3.5" />
                Purple = read from the photo
              </span>
            ) : null}
          </span>
          <Input name="store" value={v.store} onChange={(e) => set("store", e.target.value)} placeholder="e.g. Hardware House" required className={fieldCls("store")} />
        </label>
        <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
            <span>Date {tag("date")}</span>
            <Input
              type="date"
              name="date"
              value={v.date}
              onChange={(e) => set("date", e.target.value)}
              required
              className={cn("appearance-none px-3 [&::-webkit-date-and-time-value]:text-left", fieldCls("date"))}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
            <span>Total {tag("total")}</span>
            <Input name="total" inputMode="decimal" value={v.total} onChange={(e) => set("total", e.target.value)} placeholder="0.00" required className={cn("px-3 font-extrabold", fieldCls("total"))} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
            <span className="flex justify-between gap-1">
              <span>GST {tag("gst")}</span>
              {total > 0 ? (
                <button type="button" className="font-semibold text-muted-foreground underline underline-offset-2 hover:text-ink" onClick={() => set("gst", (Math.round((total * 100) / 11) / 100).toFixed(2))}>
                  ÷ 11
                </button>
              ) : null}
            </span>
            <Input name="gst" inputMode="decimal" value={v.gst} onChange={(e) => set("gst", e.target.value)} placeholder="0.00" className={cn("px-3", fieldCls("gst"))} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
            <span>
              ABN {tag("abn")} <span className="font-medium text-muted-foreground">(optional)</span>
            </span>
            <Input name="abn" inputMode="numeric" value={v.abn} onChange={(e) => set("abn", e.target.value)} className={cn("px-3", fieldCls("abn"))} />
          </label>
        </div>
      </section>

      <section className="flex flex-col gap-2.5 rounded-3xl bg-surface p-4">
        <span className="text-xs font-bold">Category</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Category">
          {categories.map((c) => (
            <label key={c} className="cursor-pointer">
              <input type="radio" name="category" value={c} checked={v.category === c} onChange={() => set("category", c)} className="peer sr-only" />
              <span className="flex h-10 items-center rounded-full border border-outline px-3.5 text-[13px] font-bold peer-checked:border-hero peer-checked:bg-hero peer-checked:text-hero-ink peer-focus-visible:ring-2 peer-focus-visible:ring-sel">{c}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2.5 rounded-3xl bg-surface p-4">
        <span className="text-xs font-bold">Paid with</span>
        <div className="grid grid-cols-3 gap-1 rounded-full bg-bg p-1" role="radiogroup" aria-label="Paid with">
          {PAID.map((p) => (
            <label key={p.v} className="min-w-0 cursor-pointer">
              <input type="radio" name="paidWith" value={p.v} checked={v.paidWith === p.v} onChange={() => set("paidWith", p.v)} className="peer sr-only" />
              <span className="flex h-10 items-center justify-center rounded-full px-1 text-center text-[12.5px] leading-tight font-bold text-muted-foreground peer-checked:bg-hero peer-checked:text-hero-ink peer-focus-visible:ring-2 peer-focus-visible:ring-sel">
                {p.label}
              </span>
            </label>
          ))}
        </div>
        {v.paidWith === "BUSINESS_CARD" && cards.length ? (
          <div className="flex flex-col gap-1.5 pt-1">
            <span className="text-xs font-bold">Which card?</span>
            {cards.map((c) => (
              <label key={c.id} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5", v.cardId === c.id ? "border-2 border-hero" : "border-outline")}>
                <input type="radio" name="cardId" value={c.id} checked={v.cardId === c.id} onChange={() => set("cardId", c.id)} className="size-[18px] accent-primary" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-bold">
                    {c.name} · ending {c.last4}
                  </span>
                  <span className="text-xs text-muted-foreground">{c.holder}</span>
                </span>
              </label>
            ))}
          </div>
        ) : null}
        <p className="text-xs leading-normal text-muted-foreground">
          {v.paidWith === "BUSINESS_CARD" ? "Kept for the records; not added to what you're owed." : "Added to what you're owed."}
        </p>
      </section>

      <section className="flex flex-col gap-3.5 rounded-3xl bg-surface p-4">
        <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
          <span>
            Job or site <span className="font-medium text-muted-foreground">(optional)</span>
          </span>
          {typingJob ? (
            <span className="flex gap-2">
              <Input name="job" value={v.job} onChange={(e) => set("job", e.target.value)} placeholder="Job number or site" autoComplete="off" autoFocus className="flex-1" />
              <Button type="button" variant="outline" className="h-12 flex-none" onClick={() => (setTypingJob(false), set("job", ""))}>
                List
              </Button>
            </span>
          ) : (
            <Pick
              name="job"
              value={v.job}
              aria-label="Job or site"
              options={[{ value: "", label: "Not for a job" }, ...jobs.map((j) => ({ value: j, label: j })), { value: "__other", label: "Not listed: type it in" }]}
              onValueChange={(x) => (x === "__other" ? (setTypingJob(true), set("job", "")) : set("job", x))}
            />
          )}
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
          Note
          <textarea
            name="note"
            rows={2}
            value={v.note}
            onChange={(e) => set("note", e.target.value)}
            placeholder="What was it for?"
            className="min-w-0 rounded-md border border-line bg-surface2 px-3.5 py-2.5 text-base outline-none focus-visible:border-sel focus-visible:ring-2 focus-visible:ring-sel-soft"
          />
        </label>
      </section>

      <SubmitButton className="h-13 text-base" disabled={busy || (!receiptId && !upload)}>
        {receiptId ? "Save Changes" : "Save Receipt"}
      </SubmitButton>
      {receiptId ? <DeleteButton id={receiptId} /> : null}
    </form>
  )
}

function DeleteButton({ id }: { id: string }) {
  const [pending, setPending] = useState(false)
  return (
    <Button
      type="button"
      variant="destructive"
      disabled={pending}
      onClick={async () => {
        if (!window.confirm("Remove this receipt from the claim?")) return
        setPending(true)
        await deleteReceipt(id)
        setPending(false)
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : <Trash2 />}
      Remove Receipt
    </Button>
  )
}

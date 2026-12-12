"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Loader2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { dayLong } from "@/lib/hours"
import { STATES, statesLabel } from "@/lib/holidays-parse"
import type { PreviewRow } from "@/lib/holidays"
import { addSource, previewSource } from "./holiday-actions"

/**
 * Adding a calendar link: paste it, say which state it's for (or let the names decide), check what it would add,
 * untick anything that isn't a day off, then add. Unticked days are kept hidden, so a refresh doesn't add them.
 */
export function AddSource() {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [url, setUrl] = useState("")
  const [states, setStates] = useState<string[]>([])
  const [rows, setRows] = useState<PreviewRow[] | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [pending, start] = useTransition()

  if (!open) {
    return (
      <Button variant="outline" size="sm" className="self-start" onClick={() => setOpen(true)}>
        <Plus />
        Add Calendar Link
      </Button>
    )
  }

  const check = () =>
    start(async () => {
      const res = await previewSource(url, states)
      if (res.error || !res.rows) return void toast.error(res.error ?? "Couldn't read that link.")
      setRows(res.rows)
      setPicked(new Set(res.rows.filter((r) => r.suggested && !r.exists).map((r) => r.key)))
    })

  const add = () =>
    start(async () => {
      const res = await addSource(name || "Calendar", url, states, [...picked])
      if (res?.error) return void toast.error(res.error)
      toast.success(res?.ok ?? "Added.")
      setOpen(false)
      setRows(null)
      setUrl("")
      setName("")
      setStates([])
    })

  const toggleState = (code: string) => {
    setStates((xs) => (xs.includes(code) ? xs.filter((x) => x !== code) : [...xs, code]))
    setRows(null)
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-surface2 p-3.5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[180px_1fr]">
        <label className="flex flex-col gap-1.5 text-xs font-bold">
          Name
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Company Calendar" />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-bold">
          iCal link
          <Input
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              setRows(null)
            }}
            placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
            inputMode="url"
          />
        </label>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-bold">Which states are these days for?</span>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {STATES.map((s) => (
            <label key={s.code} className="flex items-center gap-2 text-[13px] font-semibold">
              <input type="checkbox" checked={states.includes(s.code)} onChange={() => toggleState(s.code)} className="size-[18px] accent-primary" />
              {s.code}
            </label>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">None ticked: worked out from each day&apos;s name (“Melbourne Cup (Victoria)”), else every state. You can untick days before adding.</span>
      </div>

      {rows ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold">
              {picked.size} of {rows.length} ticked
            </span>
            <span className="flex gap-3 text-xs font-bold text-muted-foreground">
              <button type="button" className="cursor-pointer hover:text-ink" onClick={() => setPicked(new Set(rows.filter((r) => !r.exists).map((r) => r.key)))}>
                Tick all
              </button>
              <button type="button" className="cursor-pointer hover:text-ink" onClick={() => setPicked(new Set())}>
                Untick all
              </button>
            </span>
          </div>
          <ul className="flex max-h-80 flex-col overflow-y-auto rounded-lg bg-surface px-3">
            {rows.map((r) => (
              <li key={r.key} className="border-t border-line first:border-t-0">
                <label className="flex cursor-pointer items-center gap-3 py-2">
                  <input
                    type="checkbox"
                    disabled={r.exists}
                    checked={picked.has(r.key)}
                    onChange={() =>
                      setPicked((p) => {
                        const n = new Set(p)
                        if (n.has(r.key)) n.delete(r.key)
                        else n.add(r.key)
                        return n
                      })
                    }
                    className="size-[18px] flex-none accent-primary"
                  />
                  <span className="w-28 flex-none text-[13px] font-bold">{dayLong(r.date)}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold">{r.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {statesLabel(r.states)}
                      {r.fullDay ? "" : " · part day"}
                      {r.exists ? " · already on the list" : r.suggested ? "" : " · looks like an observance"}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {rows ? (
          <Button disabled={pending} onClick={add}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Add {picked.size} Day{picked.size === 1 ? "" : "s"}
          </Button>
        ) : (
          <Button disabled={pending || !url.trim()} onClick={check}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Check Link
          </Button>
        )}
        <Button variant="outline" className="bg-surface" disabled={pending} onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

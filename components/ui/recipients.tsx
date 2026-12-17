"use client"

import { useRef, useState } from "react"
import { X } from "lucide-react"
import { cn } from "cn"

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const split = (v: string) =>
  v
    .split(/[,;\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)

/**
 * Several email addresses as chips. Type an address and press Enter, comma or space (or paste a list) to add it;
 * the × or Backspace on an empty box removes one. The form gets them as one "a@x.com, b@y.com" field called `name`.
 */
export function Recipients({ name, defaultValue = "", placeholder, label }: { name: string; defaultValue?: string; placeholder?: string; label?: string }) {
  const [list, setList] = useState<string[]>(() => [...new Set(split(defaultValue))])
  const [draft, setDraft] = useState("")
  const box = useRef<HTMLInputElement>(null)

  const add = (raw: string) => {
    const more = split(raw)
    if (!more.length) return
    setList((l) => [...l, ...more.filter((a) => !l.some((x) => x.toLowerCase() === a.toLowerCase()))])
  }
  const commit = () => {
    add(draft)
    setDraft("")
  }
  // the typed address counts even if they press Save without pressing Enter first
  const value = [...list, ...split(draft).filter((a) => !list.includes(a))].join(", ")

  return (
    <div
      onClick={() => box.current?.focus()}
      className="flex min-h-12 w-full min-w-0 cursor-text flex-wrap items-center gap-1.5 rounded-md border border-line bg-surface2 px-2 py-1.5 text-base font-normal text-ink transition-colors focus-within:border-sel focus-within:ring-2 focus-within:ring-sel-soft"
    >
      <input type="hidden" name={name} value={value} />
      {list.map((a) => {
        const bad = !isEmail(a)
        return (
          <span
            key={a}
            title={bad ? "This doesn't look like an email address" : undefined}
            className={cn("inline-flex max-w-full items-center gap-1 rounded-full py-1 pr-1 pl-3 text-sm font-semibold", bad ? "bg-danger-soft text-danger" : "bg-surface text-ink")}
          >
            <span className="truncate">{a}</span>
            <button
              type="button"
              aria-label={`Remove ${a}`}
              onClick={(e) => {
                e.stopPropagation()
                setList((l) => l.filter((x) => x !== a))
              }}
              className="flex size-6 flex-none cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-surface2 hover:text-ink"
            >
              <X className="size-3.5" strokeWidth={2.6} />
            </button>
          </span>
        )
      })}
      <input
        ref={box}
        type="text"
        inputMode="email"
        autoComplete="off"
        aria-label={label}
        value={draft}
        placeholder={list.length ? "Add another" : placeholder}
        onChange={(e) => {
          const v = e.target.value
          if (/[,;\s]/.test(v)) {
            add(v)
            setDraft("")
          } else setDraft(v)
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && draft.trim()) {
            e.preventDefault()
            commit()
          } else if (e.key === "Backspace" && !draft && list.length) {
            setList((l) => l.slice(0, -1))
          }
        }}
        onBlur={commit}
        onPaste={(e) => {
          const t = e.clipboardData.getData("text")
          if (split(t).length > 1) {
            e.preventDefault()
            add(draft + t)
            setDraft("")
          }
        }}
        className="h-9 min-w-[10rem] flex-1 bg-transparent px-1.5 outline-none placeholder:text-muted-foreground"
      />
    </div>
  )
}

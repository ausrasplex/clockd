"use client"

import * as React from "react"
import { CalendarDays, Hash, Loader2, MapPin, PartyPopper, Plane, Search, Store, StickyNote, Tag, UserRound, X } from "lucide-react"
import { cn } from "cn"
import { marked } from "@/lib/search-query"
import type { SuggestGroup, SuggestKind } from "@/lib/search-suggest"

const ICONS: Record<SuggestKind, typeof Search> = { date: CalendarDays, job: MapPin, person: UserRound, leave: Plane, holiday: PartyPopper, notes: StickyNote, store: Store, category: Tag, claim: Hash }
const TONES: Record<SuggestKind, string> = {
  date: "bg-a1 text-on-a",
  job: "bg-a3 text-on-a",
  person: "bg-a2 text-on-a",
  leave: "bg-a2 text-on-a",
  holiday: "bg-a1 text-on-a",
  notes: "bg-surface2 text-ink",
  store: "bg-a3 text-on-a",
  category: "bg-a2 text-on-a",
  claim: "bg-surface2 text-ink",
}

/**
 * The search box on Timesheets, All Timesheets, All Claims and All Leave: type a date ("17/12", "last week",
 * "December") and/or words, pick from what `endpoint` suggests or press Enter. Sits in a GET form and submits it as
 * `name` (q), so the page does the searching and the result can be bookmarked. `hint` and `examples` show while empty.
 */
export function SmartSearch({
  name = "q",
  defaultValue = "",
  endpoint,
  placeholder,
  hint,
  examples,
  className,
}: {
  name?: string
  defaultValue?: string
  /** where suggestions come from, e.g. "/api/timesheets/suggest?scope=all"; ?q= is added */
  endpoint: string
  placeholder: string
  hint: string
  examples: string[]
  className?: string
}) {
  const [value, setValue] = React.useState(defaultValue)
  const [groups, setGroups] = React.useState<SuggestGroup[]>([])
  const [open, setOpen] = React.useState(false)
  const [active, setActive] = React.useState(-1)
  const [loading, setLoading] = React.useState(false)
  const input = React.useRef<HTMLInputElement>(null)
  const box = React.useRef<HTMLDivElement>(null)
  const id = React.useId()
  const items = groups.flatMap((g) => g.items)

  // suggestions, a moment after typing stops; the newest answer wins
  React.useEffect(() => {
    const q = value.trim()
    // under two letters nothing is shown, so there's nothing to fetch (the spinner starts as you type: onChange)
    if (q.length < 2) return
    const ctl = new AbortController()
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`${endpoint}${endpoint.includes("?") ? "&" : "?"}${new URLSearchParams({ q })}`, { signal: ctl.signal })
        const json = (await res.json()) as { groups: SuggestGroup[] }
        setGroups(json.groups ?? [])
        setActive(-1)
      } catch {
        // aborted, or offline: keep what's showing
      } finally {
        if (!ctl.signal.aborted) setLoading(false)
      }
    }, 160)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
  }, [value, endpoint])

  // closes when clicking anywhere else
  React.useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener("pointerdown", away)
    return () => document.removeEventListener("pointerdown", away)
  }, [open])

  const go = (q: string) => {
    setValue(q)
    setOpen(false)
    if (input.current) input.current.value = q
    // let React put the value in first, then search
    requestAnimationFrame(() => input.current?.form?.requestSubmit())
  }

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!items.length) return
      e.preventDefault()
      setOpen(true)
      setActive((a) => (e.key === "ArrowDown" ? (a + 1) % items.length : a <= 0 ? items.length - 1 : a - 1))
    } else if (e.key === "Enter" && open && active >= 0 && items[active]) {
      e.preventDefault()
      go(items[active].q)
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault()
        setOpen(false)
      }
    }
  }

  const words = value
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2)
  const showExamples = open && value.trim().length < 2
  const showList = open && value.trim().length >= 2
  // where each group's options start in the keyboard order
  const starts = groups.map((_, gi) => groups.slice(0, gi).reduce((t, g) => t + g.items.length, 0))

  return (
    <div ref={box} className={cn("relative min-w-0", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        ref={input}
        name={name}
        value={value}
        onChange={(e) => {
          setValue(e.target.value)
          setLoading(e.target.value.trim().length >= 2)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        placeholder={placeholder}
        aria-label={placeholder}
        role="combobox"
        aria-expanded={showList && items.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-o${active}` : undefined}
        autoComplete="off"
        enterKeyHint="search"
        className="h-11 w-full min-w-0 rounded-md bg-surface2 pr-10 pl-10 text-[15px] text-ellipsis outline-none focus-visible:ring-2 focus-visible:ring-sel-soft"
      />
      {loading ? (
        <Loader2 className="absolute top-1/2 right-3.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />
      ) : value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => (defaultValue ? go("") : (setValue(""), input.current?.focus()))}
          className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-surface hover:text-ink"
        >
          <X className="size-4" />
        </button>
      ) : null}

      {showExamples ? (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-40 flex flex-col gap-2 rounded-[20px] border border-line bg-surface p-3.5 shadow-menu">
          <span className="text-[11px] font-extrabold tracking-[0.06em] text-muted-foreground uppercase">{hint}</span>
          <div className="flex flex-wrap gap-1.5">
            {examples.map((x) => (
              <button
                key={x}
                type="button"
                onClick={() => {
                  setValue(x)
                  input.current?.focus()
                }}
                className="min-h-9 cursor-pointer rounded-full bg-surface2 px-3.5 text-[13px] font-bold hover:bg-[color-mix(in_srgb,var(--a1)_22%,var(--surface))]"
              >
                {x}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {showList && (items.length || !loading) ? (
        <div id={`${id}-list`} role="listbox" aria-label="Suggestions" className="absolute inset-x-0 top-[calc(100%+6px)] z-40 flex max-h-[min(420px,60vh)] flex-col gap-1 overflow-y-auto overscroll-contain rounded-[20px] border border-line bg-surface p-1.5 shadow-menu">
          {groups.map((g, gi) => (
            <div key={g.title} role="group" aria-label={g.title} className="flex flex-col">
              <span className="px-2.5 pt-2 pb-1 text-[11px] font-extrabold tracking-[0.06em] text-muted-foreground uppercase">{g.title}</span>
              {g.items.map((it, k) => {
                const i = starts[gi] + k
                const Icon = ICONS[it.kind]
                return (
                  <div
                    key={`${it.kind}-${it.label}`}
                    id={`${id}-o${i}`}
                    role="option"
                    aria-selected={i === active}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => go(it.q)}
                    onPointerMove={() => setActive(i)}
                    className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2.5 py-1.5", i === active && "bg-surface2")}
                  >
                    <span className={cn("flex size-8 flex-none items-center justify-center rounded-[10px]", TONES[it.kind])}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                      {it.kind === "date" ? it.label : marked(it.label, words).map((p, k) => (p.hit ? <b key={k} className="font-extrabold">{p.s}</b> : <span key={k}>{p.s}</span>))}
                    </span>
                    <span className="flex-none text-xs font-semibold text-muted-foreground">{it.detail}</span>
                  </div>
                )
              })}
            </div>
          ))}
          {!items.length ? <p className="px-3 py-3 text-sm text-muted-foreground">No suggestions. Press Enter to search anyway.</p> : null}
        </div>
      ) : null}
    </div>
  )
}

const TS_EXAMPLES = ["17/12", "last week", "December", "Annual Leave"]

/** Timesheet search: dates, sites and jobs, leave, public holidays, day notes, and with scope "all" people. */
export function TimesheetSearch({ scope, ...rest }: { scope: "mine" | "all"; name?: string; defaultValue?: string; placeholder: string; className?: string }) {
  return <SmartSearch {...rest} endpoint={`/api/timesheets/suggest?scope=${scope}`} hint={`Search by date, site, ${scope === "all" ? "person, " : ""}leave or notes`} examples={TS_EXAMPLES} />
}

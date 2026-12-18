"use client"

import * as React from "react"
import { Popover as P } from "radix-ui"
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "cn"
import { FIELD_LOOK, HiddenValue, type FieldLook } from "./picker-parts"

// Dates travel as "YYYY-MM-DD", like <input type="date">. Worked out with plain numbers (no time zones involved).

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const pad = (n: number) => String(n).padStart(2, "0")
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const parts = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null
}
const shift = (s: string, days: number) => {
  const p = parts(s)!
  const t = new Date(Date.UTC(p.y, p.m, p.d + days))
  return iso(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate())
}
const dow = (s: string) => {
  const p = parts(s)!
  return new Date(Date.UTC(p.y, p.m, p.d)).getUTCDay()
}
function todayIso() {
  const t = new Date()
  return iso(t.getFullYear(), t.getMonth(), t.getDate())
}
/** "2026-12-17" → "Thu 17 Dec 2026" */
export function showDate(s: string) {
  const p = parts(s)
  return p ? `${DAYS[dow(s)]} ${p.d} ${MONTHS[p.m].slice(0, 3)} ${p.y}` : ""
}

/**
 * The app's date field: a themed button that opens a month calendar (Mondays first) instead of the phone's or
 * browser's own picker. Works in plain forms like <input type="date">: give it a `name` and it posts YYYY-MM-DD,
 * and `required` stops the form until a date is picked. `value` + `onChange` when controlled, `defaultValue` when not.
 */
export function DatePicker({
  name,
  value,
  defaultValue,
  onChange,
  min,
  max,
  required,
  disabled,
  placeholder = "Choose a date",
  look = "field",
  className,
  id,
  "aria-label": ariaLabel,
}: {
  name?: string
  value?: string
  defaultValue?: string
  onChange?: (v: string) => void
  min?: string
  max?: string
  required?: boolean
  disabled?: boolean
  placeholder?: string
  look?: FieldLook
  className?: string
  id?: string
  "aria-label"?: string
}) {
  const [own, setOwn] = React.useState(defaultValue ?? "")
  const current = value ?? own
  const [open, setOpen] = React.useState(false)
  const reset = React.useCallback(() => setOwn(defaultValue ?? ""), [defaultValue])
  const trigger = React.useRef<HTMLButtonElement>(null)

  const pick = (v: string) => {
    if (value === undefined) setOwn(v)
    onChange?.(v)
    setOpen(false)
  }

  return (
    <span className="@container relative block w-full min-w-0">
      <HiddenValue name={name} value={current} required={required} onFocus={() => trigger.current?.focus()} onReset={value === undefined ? reset : undefined} />
      <P.Root open={open} onOpenChange={setOpen}>
        <P.Trigger
          ref={trigger}
          id={id}
          disabled={disabled}
          aria-label={ariaLabel ? `${ariaLabel}${current ? `: ${showDate(current)}` : ""}` : undefined}
          className={cn(
            "flex min-w-0 cursor-pointer items-center justify-between gap-2 text-left text-ink outline-none transition-colors select-none disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-sel",
            FIELD_LOOK[look],
            className
          )}
        >
          {/* the weekday only where there's room (half-width fields on a phone show "19 Dec 2026") */}
          <span className={cn("min-w-0 truncate", !current && "text-muted-foreground")}>
            {current ? (
              <>
                <span className="hidden @[12.5rem]:inline">{showDate(current).slice(0, 4)}</span>
                {showDate(current).slice(4)}
              </>
            ) : (
              placeholder
            )}
          </span>
          <CalendarDays className="size-[18px] flex-none text-muted-foreground" />
        </P.Trigger>
        <P.Portal>
          <P.Content
            // keyboard users land on the chosen day (or today), ready for the arrow keys
            onOpenAutoFocus={(e) => {
              e.preventDefault()
              ;(e.currentTarget as HTMLElement).querySelector<HTMLButtonElement>('button[data-day][tabindex="0"]')?.focus()
            }}
            align="start"
            sideOffset={6}
            collisionPadding={12}
            className="z-50 w-[min(328px,calc(100vw-24px))] rounded-[20px] border border-line bg-surface p-3 text-ink shadow-menu outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            <Calendar value={current} min={min} max={max} onPick={pick} required={required} />
          </P.Content>
        </P.Portal>
      </P.Root>
    </span>
  )
}

function Calendar({ value, min, max, onPick, required }: { value: string; min?: string; max?: string; onPick: (v: string) => void; required?: boolean }) {
  const today = todayIso()
  const start = parts(value) ? value : min && today < min ? min : max && today > max ? max : today
  // the day with keyboard focus, and the month on show
  const [focus, setFocus] = React.useState(start)
  const [month, setMonth] = React.useState(() => start.slice(0, 7))
  const grid = React.useRef<HTMLDivElement>(null)
  const moved = React.useRef(false)

  const y = +month.slice(0, 4)
  const m = +month.slice(5, 7) - 1
  const first = iso(y, m, 1)
  // six rows from the Monday on or before the 1st
  const lead = (dow(first) + 6) % 7
  const cells = Array.from({ length: 42 }, (_, i) => shift(first, i - lead))
  const rows = cells.slice(35).every((c) => c.slice(0, 7) !== month) ? cells.slice(0, 35) : cells
  const off = (d: string) => (min && d < min) || (max && d > max)

  const goMonth = (n: number) => {
    const t = new Date(Date.UTC(y, m + n, 1))
    setMonth(`${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`)
  }
  const goto = (d: string) => {
    setFocus(d)
    if (d.slice(0, 7) !== month) setMonth(d.slice(0, 7))
    moved.current = true
  }
  // keep keyboard focus on the focused day after moving with the arrows
  React.useEffect(() => {
    if (!moved.current) return
    moved.current = false
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus()
  }, [focus, month])

  const onKey = (e: React.KeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (e.key in step) goto(shift(focus, step[e.key]))
    else if (e.key === "PageUp" || e.key === "PageDown") {
      const p = parts(focus)!
      const t = new Date(Date.UTC(p.y, p.m + (e.key === "PageUp" ? -1 : 1), 1))
      const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
      goto(iso(t.getUTCFullYear(), t.getUTCMonth(), Math.min(p.d, last)))
    } else if (e.key === "Home") goto(shift(focus, -((dow(focus) + 6) % 7)))
    else if (e.key === "End") goto(shift(focus, 6 - ((dow(focus) + 6) % 7)))
    else return
    e.preventDefault()
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 pl-2">
        <span className="text-[15px] font-extrabold" aria-live="polite">
          {MONTHS[m]} {y}
        </span>
        <span className="flex gap-1">
          <NavButton label="Previous month" onClick={() => goMonth(-1)}>
            <ChevronLeft className="size-[18px]" />
          </NavButton>
          <NavButton label="Next month" onClick={() => goMonth(1)}>
            <ChevronRight className="size-[18px]" />
          </NavButton>
        </span>
      </div>
      <div role="grid" aria-label={`${MONTHS[m]} ${y}`} ref={grid} onKeyDown={onKey} className="flex flex-col gap-0.5">
        <div role="row" className="grid grid-cols-7">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <span key={d} role="columnheader" aria-label={d} className="py-1 text-center text-[11px] font-extrabold tracking-[0.04em] text-muted-foreground uppercase">
              {d.slice(0, 2)}
            </span>
          ))}
        </div>
        {Array.from({ length: rows.length / 7 }, (_, r) => (
          <div role="row" key={r} className="grid grid-cols-7">
            {rows.slice(r * 7, r * 7 + 7).map((d) => {
              const inMonth = d.slice(0, 7) === month
              const chosen = d === value
              const isToday = d === today
              const disabled = Boolean(off(d))
              return (
                <span role="gridcell" key={d} aria-selected={chosen} className="flex justify-center">
                  <button
                    type="button"
                    data-day={d}
                    tabIndex={d === focus ? 0 : -1}
                    disabled={disabled}
                    aria-label={`${showDate(d)}${isToday ? ", today" : ""}`}
                    aria-pressed={chosen}
                    onClick={() => onPick(d)}
                    onFocus={() => setFocus(d)}
                    className={cn(
                      "flex size-10 cursor-pointer items-center justify-center rounded-full text-sm font-bold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-sel",
                      chosen ? "bg-hero text-hero-ink" : "hover:bg-surface2",
                      !chosen && isToday && "text-sel ring-[1.5px] ring-sel ring-inset",
                      !chosen && !inMonth && "text-muted-foreground/60 font-semibold",
                      disabled && "cursor-not-allowed text-muted-foreground/35 line-through hover:bg-transparent"
                    )}
                  >
                    {+d.slice(8)}
                  </button>
                </span>
              )
            })}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
        {!required && value ? (
          <button type="button" onClick={() => onPick("")} className="min-h-10 cursor-pointer rounded-full px-3 text-[13px] font-bold text-muted-foreground hover:bg-surface2 hover:text-ink">
            Clear
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          disabled={Boolean(off(today))}
          onClick={() => onPick(today)}
          className="min-h-10 cursor-pointer rounded-full bg-surface2 px-4 text-[13px] font-extrabold hover:bg-[color-mix(in_srgb,var(--a1)_22%,var(--surface))] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Today
        </button>
      </div>
    </div>
  )
}

function NavButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex size-10 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface2 focus-visible:ring-2 focus-visible:ring-sel focus-visible:outline-none">
      {children}
    </button>
  )
}

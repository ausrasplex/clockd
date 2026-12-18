"use client"

import * as React from "react"
import { Popover as P } from "radix-ui"
import { Clock } from "lucide-react"
import { cn } from "cn"
import { FIELD_LOOK, HiddenValue, type FieldLook } from "./picker-parts"

// Times travel as "HH:MM" (24-hour), like <input type="time">, and show as "7:30 am".

const pad = (n: number) => String(n).padStart(2, "0")
const parse = (s: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(s)
  return m ? { h: +m[1], m: +m[2] } : null
}
/** "15:30" → "3:30 pm" */
export function showTime12(s: string) {
  const t = parse(s)
  if (!t) return ""
  return `${t.h % 12 || 12}:${pad(t.m)} ${t.h < 12 ? "am" : "pm"}`
}

const HOURS = [6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5] // the working day first
/** With nothing picked yet: 5–11 are mornings, 12–4 afternoons. */
const guessPm = (h12: number) => h12 === 12 || h12 < 5

/**
 * The app's time field: a themed button that opens hour and minute buttons (big enough for thumbs) instead of the
 * phone's or browser's own picker. Works in plain forms like <input type="time">: `name` posts HH:MM, `required`
 * stops the form until a time is picked. `value` + `onChange` when controlled, `defaultValue` when not.
 * `step`: minutes between the minute buttons (5 by default).
 */
export function TimePicker({
  name,
  value,
  defaultValue,
  onChange,
  required,
  disabled,
  step = 5,
  placeholder = "Choose a time",
  look = "field",
  className,
  id,
  "aria-label": ariaLabel,
}: {
  name?: string
  value?: string
  defaultValue?: string
  onChange?: (v: string) => void
  required?: boolean
  disabled?: boolean
  step?: number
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
  const t = parse(current)

  const set = (v: string, close = false) => {
    if (value === undefined) setOwn(v)
    onChange?.(v)
    if (close) setOpen(false)
  }
  const to24 = (h12: number, pm: boolean) => (h12 % 12) + (pm ? 12 : 0)
  const pm = t ? t.h >= 12 : null
  const h12 = t ? t.h % 12 || 12 : null

  const minutes = Array.from({ length: Math.floor(60 / step) }, (_, i) => i * step)

  return (
    <span className="relative block w-full min-w-0">
      <HiddenValue name={name} value={current} required={required} onFocus={() => trigger.current?.focus()} onReset={value === undefined ? reset : undefined} />
      <P.Root open={open} onOpenChange={setOpen}>
        <P.Trigger
          ref={trigger}
          id={id}
          disabled={disabled}
          aria-label={ariaLabel ? `${ariaLabel}${current ? `: ${showTime12(current)}` : ""}` : undefined}
          className={cn(
            "flex min-w-0 cursor-pointer items-center justify-between gap-2 text-left text-ink outline-none transition-colors select-none disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-sel",
            FIELD_LOOK[look],
            className
          )}
        >
          <span className={cn("min-w-0 truncate tabular-nums", !current && "text-muted-foreground")}>{current ? showTime12(current) : placeholder}</span>
          <Clock className="size-[18px] flex-none text-muted-foreground" />
        </P.Trigger>
        <P.Portal>
          <P.Content
            // keyboard users land on the chosen hour, or the first one
            onOpenAutoFocus={(e) => {
              e.preventDefault()
              const box = e.currentTarget as HTMLElement
              ;(box.querySelector<HTMLButtonElement>('[aria-label="Hour"] button[aria-pressed="true"]') ?? box.querySelector<HTMLButtonElement>('[aria-label="Hour"] button'))?.focus()
            }}
            align="start"
            sideOffset={6}
            collisionPadding={12}
            className="z-50 flex w-[min(312px,calc(100vw-24px))] flex-col gap-3 rounded-[20px] border border-line bg-surface p-3 text-ink shadow-menu outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            <div className="flex items-center justify-between gap-2 pl-1">
              <span className={cn("text-2xl font-extrabold tabular-nums", !t && "text-muted-foreground")} aria-live="polite">
                {t ? showTime12(current) : "--:--"}
              </span>
              <span role="radiogroup" aria-label="Morning or afternoon" className="flex gap-1 rounded-full bg-surface2 p-1">
                {(["am", "pm"] as const).map((x) => {
                  const on = pm === (x === "pm")
                  return (
                    <button
                      key={x}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => set(`${pad(to24(h12 ?? (x === "am" ? 7 : 12), x === "pm"))}:${pad(t?.m ?? 0)}`)}
                      className={cn(
                        "min-h-9 min-w-12 cursor-pointer rounded-full px-3 text-[13px] font-extrabold uppercase outline-none focus-visible:ring-2 focus-visible:ring-sel",
                        on ? "bg-hero text-hero-ink" : "text-muted-foreground hover:text-ink"
                      )}
                    >
                      {x}
                    </button>
                  )
                })}
              </span>
            </div>

            <Group label="Hour">
              {HOURS.map((h) => (
                <Chip key={h} on={h === h12} label={`${h} o'clock`} onClick={() => set(`${pad(to24(h, pm ?? guessPm(h)))}:${pad(t?.m ?? 0)}`)}>
                  {h}
                </Chip>
              ))}
            </Group>
            <Group label="Minutes">
              {minutes.map((mm) => (
                <Chip key={mm} on={t?.m === mm} label={`${mm} minutes past`} onClick={() => set(`${pad(t ? t.h : to24(7, false))}:${pad(mm)}`, true)} strong={mm % 15 === 0}>
                  :{pad(mm)}
                </Chip>
              ))}
            </Group>

            <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
              {!required && current ? (
                <button type="button" onClick={() => set("", true)} className="min-h-10 cursor-pointer rounded-full px-3 text-[13px] font-bold text-muted-foreground hover:bg-surface2 hover:text-ink">
                  Clear
                </button>
              ) : (
                <span className="pl-1 text-xs text-muted-foreground">Pick the hour, then the minutes</span>
              )}
              <button type="button" onClick={() => setOpen(false)} className="min-h-10 cursor-pointer rounded-full bg-surface2 px-4 text-[13px] font-extrabold hover:bg-[color-mix(in_srgb,var(--a1)_22%,var(--surface))]">
                Done
              </button>
            </div>
          </P.Content>
        </P.Portal>
      </P.Root>
    </span>
  )
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <span className="pl-1 text-[11px] font-extrabold tracking-[0.06em] text-muted-foreground uppercase">{label}</span>
      <div className="grid grid-cols-6 gap-1">{children}</div>
    </div>
  )
}

function Chip({ on, label, onClick, strong, children }: { on: boolean; label: string; onClick: () => void; strong?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex h-10 cursor-pointer items-center justify-center rounded-xl text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-sel",
        on ? "bg-hero font-extrabold text-hero-ink" : cn("bg-surface2 hover:bg-[color-mix(in_srgb,var(--a1)_22%,var(--surface))]", strong ? "font-extrabold" : "font-semibold text-muted-foreground")
      )}
    >
      {children}
    </button>
  )
}

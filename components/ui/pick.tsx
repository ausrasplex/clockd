"use client"

import * as React from "react"
import { Select as P } from "radix-ui"
import { Check, ChevronDown } from "lucide-react"
import { cn } from "cn"

/** group: options with the same group sit together under it as a heading (e.g. business cards by who holds them). */
export type PickOption = { value: string; label: string; hint?: string; group?: string }

/** Radix can't hold an empty value, but "" means "none / any" all over the app, so it travels as this inside. */
const NONE = "__none__"
const inner = (v: string) => (v === "" ? NONE : v)
const outer = (v: string) => (v === NONE ? "" : v)

const LOOK = {
  // a form field: same size, colour and focus ring as Input
  field:
    "h-12 w-full rounded-md border border-line bg-surface2 pr-3 pl-3.5 text-base font-medium focus-visible:border-sel focus-visible:ring-2 focus-visible:ring-sel-soft",
  // a filter above a list: a white pill like the outline buttons
  pill: "h-11 rounded-full border border-outline bg-surface pr-3 pl-4 text-[13px] font-bold focus-visible:ring-2 focus-visible:ring-sel-soft",
} as const

/** The top and bottom edge of a long list: a soft shadow in the list's background colour. Not clickable; just swipe. */
const FADE = "pointer-events-none absolute inset-x-0 z-10 h-9 from-surface via-surface/80 to-transparent"

/**
 * The app's dropdown: a themed button that opens a rounded list (Soft theme, big touch targets) instead of the
 * phone's or browser's own picker.
 *
 * Works in plain forms: give it a `name` and it posts its value like a <select> (a hidden input, so "" posts as "").
 * Use `value` + `onValueChange` when it's controlled, or `defaultValue` when it isn't.
 */
export function Pick({
  options,
  name,
  value,
  defaultValue,
  onValueChange,
  placeholder = "Choose…",
  look = "field",
  className,
  id,
  disabled,
  required,
  "aria-label": ariaLabel,
}: {
  options: PickOption[]
  name?: string
  value?: string
  defaultValue?: string
  onValueChange?: (v: string) => void
  placeholder?: string
  look?: keyof typeof LOOK
  className?: string
  id?: string
  disabled?: boolean
  required?: boolean
  "aria-label"?: string
}) {
  const [own, setOwn] = React.useState(defaultValue ?? "")
  const current = value ?? own
  const known = options.some((o) => o.value === current)
  return (
    <>
      {name ? <input type="hidden" name={name} value={current} /> : null}
      <P.Root
        value={known ? inner(current) : undefined}
        onValueChange={(v) => {
          const out = outer(v)
          if (value === undefined) setOwn(out)
          onValueChange?.(out)
        }}
        disabled={disabled}
        required={required}
      >
        <P.Trigger
          id={id}
          aria-label={ariaLabel}
          className={cn(
            "flex min-w-0 cursor-pointer items-center justify-between gap-2 text-left text-ink outline-none transition-colors select-none data-placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-sel",
            LOOK[look],
            className
          )}
        >
          <span className="min-w-0 truncate">
            <P.Value placeholder={placeholder} />
          </span>
          <P.Icon asChild>
            <ChevronDown className="size-4 flex-none text-muted-foreground transition-transform [[data-state=open]>transition-transform [[data-state=open]>&]:rotate-180]:rotate-180" />
          </P.Icon>
        </P.Trigger>
        <P.Portal>
          <P.Content
            position="popper"
            sideOffset={6}
            collisionPadding={12}
            className="relative z-50 max-h-[min(var(--radix-select-content-available-height),22rem)] min-w-(--radix-select-trigger-width) overflow-hidden rounded-[20px] border border-line bg-surface text-ink shadow-menu data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            {/* no arrows: a fade in the list's own colour shows there's more above (Radix only shows it then) */}
            <P.ScrollUpButton aria-hidden className={FADE + " top-0 bg-linear-to-b"} />
            <P.Viewport className="p-1.5">
              {/* consecutive options sharing a group go in one SelectGroup (Radix needs labels inside one) */}
              {options
                .reduce<{ group?: string; items: PickOption[] }[]>((runs, o) => {
                  const last = runs[runs.length - 1]
                  if (last && last.group === o.group) last.items.push(o)
                  else runs.push({ group: o.group, items: [o] })
                  return runs
                }, [])
                .map((run, r) => {
                  const items = run.items.map((o) => (
                    <P.Item
                      key={o.value}
                      value={inner(o.value)}
                      className={cn(
                        "relative flex min-h-11 cursor-pointer items-center rounded-xl py-2 pr-9 pl-3 text-[15px] font-semibold outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-surface2 data-[state=checked]:bg-[color-mix(in_srgb,var(--a1)_22%,var(--surface))]",
                        o.group && "pl-5"
                      )}
                    >
                      <span className="flex min-w-0 flex-col">
                        <P.ItemText>{o.label}</P.ItemText>
                        {o.hint ? <span className="text-xs font-medium text-muted-foreground">{o.hint}</span> : null}
                      </span>
                      <P.ItemIndicator className="absolute right-3 flex items-center">
                        <Check className="size-4" strokeWidth={2.6} />
                      </P.ItemIndicator>
                    </P.Item>
                  ))
                  return run.group ? (
                    <P.Group key={`g${r}`}>
                      <P.Label className="px-3 pt-3 pb-1 text-[11px] font-extrabold tracking-[0.06em] text-muted-foreground uppercase">{run.group}</P.Label>
                      {items}
                    </P.Group>
                  ) : (
                    <React.Fragment key={`g${r}`}>{items}</React.Fragment>
                  )
                })}
            </P.Viewport>
            <P.ScrollDownButton aria-hidden className={FADE + " bottom-0 bg-linear-to-t"} />
          </P.Content>
        </P.Portal>
      </P.Root>
    </>
  )
}

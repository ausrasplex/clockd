"use client"

import * as React from "react"

// Shared by DatePicker and TimePicker.

/** How the button looks: a form field (like Input), or a timesheet row's field (white, like the week editor's). */
export const FIELD_LOOK = {
  field:
    "h-12 w-full rounded-md border border-line bg-surface2 px-3 text-base font-medium focus-visible:border-sel focus-visible:ring-2 focus-visible:ring-sel-soft aria-invalid:border-danger",
  row: "h-12 w-full rounded-md border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] bg-surface px-3 text-base font-medium focus-visible:border-sel focus-visible:ring-2 focus-visible:ring-sel-soft",
} as const
export type FieldLook = keyof typeof FIELD_LOOK

/**
 * The value a form posts, in an input laid invisibly over the button, so `required` works like a real date or time
 * field: the browser stops the form and shows its "please fill in" note right on the button.
 */
export function HiddenValue({ name, value, required, onFocus, onReset }: { name?: string; value: string; required?: boolean; onFocus: () => void; onReset?: () => void }) {
  const ref = React.useRef<HTMLInputElement>(null)
  // a form that resets (React does after a form action) puts the picker back to its starting value, like real inputs
  React.useEffect(() => {
    const form = ref.current?.form
    if (!form || !onReset) return
    form.addEventListener("reset", onReset)
    return () => form.removeEventListener("reset", onReset)
  }, [onReset])
  if (!name && !required) return null
  return (
    <input
      ref={ref}
      name={name}
      value={value}
      required={required}
      onChange={() => {}}
      onFocus={onFocus}
      tabIndex={-1}
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0"
    />
  )
}

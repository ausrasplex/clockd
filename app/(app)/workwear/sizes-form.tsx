"use client"

import { Pick } from "@/components/ui/pick"
import { Textarea } from "@/components/ui/textarea"
import { SIZE_FIELDS, type Sizes } from "@/lib/workwear"
import { ActionForm, SubmitButton } from "../admin/forms"
import { saveSizes } from "./actions"

/** Their clothing sizes on Me: one dropdown per kind of clothing (two to a row on wider screens) and a note. */
export function SizesForm({ sizes }: { sizes: Sizes }) {
  return (
    <ActionForm action={saveSizes} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {SIZE_FIELDS.map((f) => (
          <label key={f.key} className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
            {f.label}
            <Pick name={f.key} defaultValue={sizes[f.key] ?? ""} placeholder="Not set" options={[{ value: "", label: "Not set" }, ...f.options]} />
          </label>
        ))}
      </div>
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        Anything else about fit (optional)
        <Textarea name="notes" defaultValue={sizes.notes ?? ""} maxLength={300} rows={2} placeholder="e.g. Prefer cargo pants, wide-fit boots" />
      </label>
      <SubmitButton variant="outline">Save Sizes</SubmitButton>
    </ActionForm>
  )
}

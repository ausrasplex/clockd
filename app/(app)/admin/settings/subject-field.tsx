"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { DEFAULT_SUBJECT, subjectLine, unknownPlaceholders } from "@/lib/subject"

const COMMON = ["name", "firstName", "company", "ending", "range", "Period", "total", "normal", "overtime", "ref"]

/** The email subject, with a live preview using sample hours and a tap-to-add list of placeholders. */
export function SubjectField({ initial, values }: { initial: string; values: Record<string, string> }) {
  const [v, setV] = useState(initial)
  const bad = unknownPlaceholders(v, Object.keys(values))
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
      <label htmlFor="emailSubject">Subject</label>
      <Input id="emailSubject" name="emailSubject" value={v} onChange={(e) => setV(e.target.value)} placeholder={DEFAULT_SUBJECT} maxLength={200} />
      <div className="flex flex-wrap gap-1">
        {COMMON.filter((k) => k in values).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setV((x) => `${x || DEFAULT_SUBJECT}${x.endsWith(" ") || !x ? "" : " "}{${k}}`)}
            title={values[k]}
            className="rounded-full bg-surface2 px-2 py-1 font-mono text-[11px] font-semibold text-muted-foreground hover:text-ink"
          >
            {`{${k}}`}
          </button>
        ))}
      </div>
      <span className="rounded-md bg-surface2 p-2.5 text-[13px] font-semibold">
        <span className="text-muted-foreground">Looks like: </span>
        {subjectLine(v, values)}
      </span>
      {bad.length ? <span className="font-semibold text-danger">Not a placeholder: {bad.map((b) => `{${b}}`).join(", ")}. It&apos;ll show as typed.</span> : null}
      <span className="font-medium text-muted-foreground">
        Leave blank for the default. [AMENDED] or [PLEASE IGNORE] is always added at the front when it applies. All placeholders are listed in docs/pdf-layouts.md.
      </span>
    </div>
  )
}

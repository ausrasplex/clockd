import { marked } from "@/lib/search-query"
import type { MatchLine } from "@/lib/timesheet-search"

/** Why a timesheet turned up in a search: "Thu 17 Dec · 18 Collins St fit-out", searched words marked. */
export function MatchLines({ lines, words, max = 3 }: { lines: MatchLine[]; words: string[]; max?: number }) {
  if (!lines.length) return null
  return (
    <span className="flex flex-col gap-0.5 pt-1">
      {lines.slice(0, max).map((l) => (
        <span key={l.date} className="flex min-w-0 gap-1.5 text-xs leading-snug">
          <span className="flex-none font-bold text-ink">{l.day}</span>
          <span className="line-clamp-2 min-w-0 text-muted-foreground">
            {l.items.map((t, i) => (
              <span key={i}>
                {i ? ", " : ""}
                {marked(t, words).map((p, k) =>
                  p.hit ? (
                    <mark key={k} className="rounded-[4px] bg-[color-mix(in_srgb,var(--a3)_70%,transparent)] px-0.5 font-semibold text-ink">
                      {p.s}
                    </mark>
                  ) : (
                    <span key={k}>{p.s}</span>
                  )
                )}
              </span>
            ))}
          </span>
        </span>
      ))}
      {lines.length > max ? <span className="text-xs font-semibold text-muted-foreground">+{lines.length - max} more day{lines.length - max === 1 ? "" : "s"}</span> : null}
    </span>
  )
}

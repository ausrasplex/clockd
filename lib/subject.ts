// The email subject: a line with {placeholders}, the same ones PDF layouts use (lib/pdf/spec.ts PLACEHOLDERS).
// No server imports, so Settings can preview it as you type.

export const DEFAULT_SUBJECT = "Timesheet · {name} · {ending} · {total}"

/** Fills a subject line. Unknown {words} stay as typed; blank means the default. */
export function subjectLine(template: string, values: Record<string, string>) {
  const fill = (t: string) =>
    t
      .replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? values[k] : m))
      .replace(/\s+/g, " ")
      .trim()
  return (fill(template) || fill(DEFAULT_SUBJECT)).slice(0, 250)
}

/** {words} in a template that aren't placeholders, to warn about typos. */
export function unknownPlaceholders(template: string, known: string[]) {
  return [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].filter((k) => !known.includes(k))
}

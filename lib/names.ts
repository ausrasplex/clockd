/**
 * Capitalises the first letter of every word: "st vincents hospital" → "St Vincents Hospital".
 * Letters already in capitals stay that way (McDonald, ACME, J-2214), so it never undoes someone's care.
 * Words split on spaces, hyphens, slashes and brackets; O'brien → O'Brien, but Vincent's stays Vincent's.
 */
export function titleCase(s: string): string {
  return s
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(^|[\s\-/(&+])(\p{Ll})/gu, (_, before: string, c: string) => before + c.toUpperCase())
    .replace(/(^|[\s\-/(])([OD])'(\p{Ll})/gu, (_, before: string, l: string, c: string) => `${before}${l}'${c.toUpperCase()}`)
}

/** A key for matching names loosely: case, spacing and separators don't matter. */
export const nameKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()

/** "J-2214 · 18 Collins St" → { code: "J-2214", name: "18 Collins St" }. Anything else is all name. */
export function splitJobLabel(label: string): { code: string; name: string } {
  const t = titleCase(label)
  const m = t.match(/^([A-Za-z]{1,4}-?\d{2,}[A-Za-z]?)(?:\s*[·:|–—-]\s*|\s+)(.+)$/) ?? t.match(/^([A-Za-z]{1,4}-?\d{2,}[A-Za-z]?)$/)
  if (m) return { code: m[1].toUpperCase(), name: (m[2] ?? "").trim() }
  return { code: "", name: t }
}

export const jobLabelOf = (j: { code: string; name: string }) => [j.code, j.name].filter(Boolean).join(" · ")

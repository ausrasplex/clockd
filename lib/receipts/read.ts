// Pulls the details out of a receipt's text (from Tesseract, or a PDF's own text). Pure, so it's tested.
// It only fills what it finds; people check every field before saving.

export type ReadResult = {
  store?: string
  date?: string // YYYY-MM-DD
  totalCents?: number
  gstCents?: number
  abn?: string // 11 digits
  last4?: string // a card's last 4 digits, to match a business card
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
const AMOUNT = /(?:\$\s?)?(\d{1,3}(?:,\d{3})*|\d+)[.,](\d{2})(?!\d)/g

const amountsIn = (line: string) => [...line.matchAll(AMOUNT)].map((m) => Number(m[1].replace(/,/g, "")) * 100 + Number(m[2]))

function pad(n: number) {
  return String(n).padStart(2, "0")
}

function validDate(y: number, m: number, d: number) {
  if (y < 100) y += 2000
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return undefined
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : undefined
}

/** Australian receipts: day first. Also 2026-12-02 and "2 Dec 2026". */
export function findDate(text: string): string | undefined {
  for (const m of text.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) {
    const d = validDate(+m[1], +m[2], +m[3])
    if (d) return d
  }
  for (const m of text.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/g)) {
    const d = validDate(+m[3], +m[2], +m[1])
    if (d) return d
  }
  for (const m of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3})[a-z]*[\s,-]+(\d{2,4})\b/gi)) {
    const mo = MONTHS.indexOf(m[2].toLowerCase())
    const d = mo >= 0 ? validDate(+m[3], mo + 1, +m[1]) : undefined
    if (d) return d
  }
  return undefined
}

/** The total: the TOTAL line (not subtotal or net total, which is before GST), then AMOUNT DUE / BALANCE / EFTPOS, then the biggest amount. */
export function findTotal(lines: string[]): number | undefined {
  const tests = [/\b(grand\s+)?total\b(?!\s*(gst|tax|savings?|items?|discount))/i, /\b(amount\s+(due|paid)|balance\s+due|to\s+pay|eftpos|purchase|card\s+amount)\b/i]
  for (const re of tests) {
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i]
      if (!re.test(l) || /(sub\s*-?\s*|net\s+)total/i.test(l)) continue
      const a = amountsIn(l)
      if (a.length) return a[a.length - 1]
      const next = lines[i + 1] && amountsIn(lines[i + 1])
      if (next && next.length) return next[next.length - 1]
    }
  }
  const all = lines.flatMap(amountsIn)
  return all.length ? Math.max(...all) : undefined
}

export function findGst(lines: string[], total?: number): number | undefined {
  for (const l of lines) {
    if (!/\bgst\b|\btax\b/i.test(l) || /\babn\b|tax\s+invoice/i.test(l)) continue
    const a = amountsIn(l).filter((x) => !total || x < total)
    if (a.length) return a[a.length - 1]
  }
  return undefined
}

/**
 * The store: the first line near the top that reads like a name (letters, not an address, phone, ABN or heading).
 * Specks read off the background ("& \\", "R . 1 he") are skipped: a name has a real word and is mostly letters.
 */
export function findStore(lines: string[]): string | undefined {
  for (const l of lines.slice(0, 6)) {
    const t = l.replace(/[^\p{L}\p{N}&'.\- ]/gu, " ").replace(/\s+/g, " ").trim()
    const letters = t.replace(/[^\p{L}]/gu, "").length
    if (letters < 3 || !/\p{L}{3,}/u.test(t) || letters < t.replace(/\s/g, "").length * 0.6) continue
    if (/^(tax\s+invoice|receipt|invoice|abn|ph|phone|tel|welcome|customer\s+copy|merchant\s+copy|eftpos)\b/i.test(t)) continue
    if (/^\d+\s+\w+\s+(st|street|rd|road|ave|avenue|hwy|highway|pde|parade|dr|drive|ln|lane|bvd|blvd)\b/i.test(t)) continue
    return t.length > 60 ? t.slice(0, 60) : t
  }
  return undefined
}

export function readReceiptText(text: string): ReadResult {
  // "G.S.T" and "G S T" read as GST
  text = text.replace(/\bG\s?\.?\s?S\s?\.?\s?T\b\.?/gi, "GST")
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const out: ReadResult = {}
  const store = findStore(lines)
  if (store) out.store = tidyStore(store)
  const date = findDate(text)
  if (date) out.date = date
  const total = findTotal(lines)
  if (total) out.totalCents = total
  const gst = findGst(lines, total)
  if (gst !== undefined) out.gstCents = gst
  const abn = text.match(/\bABN[:\s]*((?:\d\s?){11})\b/i)
  if (abn) out.abn = abn[1].replace(/\s/g, "")
  // "VISA ****1046" at the end of a line, or "Visa Credit x1046" anywhere in it
  const card = text.match(/(?:visa|mastercard|master|amex|debit|credit|card|eftpos)[^\n]*?(\d{4})\s*$/im) ?? text.match(/(?:visa|mastercard|master|amex|debit|credit|card|eftpos)[^\n]*?[x*•]\s?(\d{4})\b/i)
  if (card) out.last4 = card[1]
  return out
}

/** "METRO FUEL SOUTHBANK" → "Metro Fuel Southbank"; mixed case is left alone. */
function tidyStore(s: string) {
  return s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s\-&/])(\p{L})/gu, (_, a: string, c: string) => a + c.toUpperCase()) : s
}

// Money is kept as whole cents. Australian dollars; GST is 10%, so the GST in a GST-inclusive total is total ÷ 11.

/** "$1,234.50", "1234.5", "12" → cents. null when it isn't an amount. */
export function parseMoney(v: string): number | null {
  const t = v.replace(/[$,\s]/g, "").replace(/^AUD/i, "")
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null
  return Math.round(Number(t) * 100)
}

/** 123450 → "$1,234.50" */
export function showMoney(cents: number) {
  const neg = cents < 0
  const v = Math.abs(cents)
  const d = Math.floor(v / 100).toLocaleString("en-AU")
  return `${neg ? "-" : ""}$${d}.${String(v % 100).padStart(2, "0")}`
}

/** 123450 → "1234.50", for inputs and CSV */
export const plainMoney = (cents: number) => (cents / 100).toFixed(2)

/** The GST in a GST-inclusive total. */
export const gstOf = (totalCents: number) => Math.round(totalCents / 11)

/** For small tiles: whole dollars from $1,000 up ("$1,285"), so big totals still fit on a phone. */
export const tileMoney = (cents: number) => (Math.abs(cents) >= 100000 ? showMoney(Math.round(cents / 100) * 100).replace(/\.00$/, "") : showMoney(cents))

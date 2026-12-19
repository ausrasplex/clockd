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

/** For tight spots like the hero tiles: "$84.50", or whole dollars from $1,000 ("$1,235"). */
export function showMoneyShort(cents: number) {
  return Math.abs(cents) < 100000 ? showMoney(cents) : `${cents < 0 ? "-" : ""}$${Math.round(Math.abs(cents) / 100).toLocaleString("en-AU")}`
}

/** 123450 → "1234.50", for inputs and CSV */
export const plainMoney = (cents: number) => (cents / 100).toFixed(2)

/** The GST in a GST-inclusive total. */
export const gstOf = (totalCents: number) => Math.round(totalCents / 11)


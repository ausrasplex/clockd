// Workwear: each person keeps their clothing sizes on Me, and asks for items from a list admins keep (with photos).
// An item says which of a person's sizes it uses, so the size fills in when they ask for it.
// Used on the server and in the browser (no server-only imports here).

const TOPS = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "6XL"]
// Australian workwear pants and shorts go by waist in cm (77R, 82R …)
const WAISTS = ["72", "77", "82", "87", "92", "97", "102", "107", "112", "117", "122", "127", "132", "137"].map((cm) => ({ value: cm, label: `${cm} cm` }))
const BOOTS = ["4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"].flatMap((n) => (Number(n) < 13 ? [n, `${n}.5`] : [n]))

export type SizeOption = { value: string; label: string }
const plain = (xs: string[]): SizeOption[] => xs.map((x) => ({ value: x, label: x }))

/** The sizes each person keeps on Me, in order. `item` false: not a size an item can use (pants leg). */
export const SIZE_FIELDS: { key: string; label: string; hint: string; options: SizeOption[]; item?: false }[] = [
  { key: "shirt", label: "Shirts & polos", hint: "Shirt size", options: plain(TOPS) },
  { key: "jacket", label: "Jackets & jumpers", hint: "Jacket size", options: plain(TOPS) },
  { key: "pants", label: "Pants (waist)", hint: "Pants waist", options: WAISTS },
  { key: "leg", label: "Pants leg", hint: "Leg length", options: plain(["Short", "Regular", "Long"]), item: false },
  { key: "shorts", label: "Shorts (waist)", hint: "Shorts waist", options: WAISTS },
  { key: "boots", label: "Boots & shoes (AU/UK)", hint: "Boot size", options: BOOTS.map((b) => ({ value: b, label: `${b} AU/UK` })) },
  { key: "gloves", label: "Gloves", hint: "Glove size", options: plain(["XS", "S", "M", "L", "XL", "2XL", "3XL"]) },
  { key: "hat", label: "Hats", hint: "Hat size", options: plain(["S", "M", "L", "XL", "S/M", "L/XL", "One size"]) },
]

export type Sizes = Record<string, string> & { notes?: string }

/** A person's saved sizes from the database (anything unknown is dropped). */
export function sizesOf(raw: unknown): Sizes {
  const out: Sizes = {}
  if (!raw || typeof raw !== "object") return out
  const r = raw as Record<string, unknown>
  for (const f of SIZE_FIELDS) {
    const v = r[f.key]
    if (typeof v === "string" && f.options.some((o) => o.value === v)) out[f.key] = v
  }
  if (typeof r.notes === "string" && r.notes.trim()) out.notes = r.notes.trim().slice(0, 300)
  return out
}

export const sizeLabel = (key: string, value: string) => SIZE_FIELDS.find((f) => f.key === key)?.options.find((o) => o.value === value)?.label ?? value

/** What an admin can pick for an item's sizes. */
export const SIZE_KINDS: SizeOption[] = [
  ...SIZE_FIELDS.filter((f) => f.item !== false).map((f) => ({ value: f.key, label: `Their ${f.hint.toLowerCase()}` })),
  { value: "custom", label: "Its own sizes" },
  { value: "none", label: "No size (one size)" },
]

type ItemLike = { sizeKind: string; sizes: string[] }

/** The sizes someone can pick for an item; empty: it has no size. */
export function sizeOptions(item: ItemLike): SizeOption[] {
  if (item.sizeKind === "custom") return plain(item.sizes)
  return SIZE_FIELDS.find((f) => f.key === item.sizeKind && f.item !== false)?.options ?? []
}

/** The size that fills in for this person, from their saved sizes ("" when they haven't set it). */
export function defaultSize(item: ItemLike, sizes: Sizes): string {
  const opts = sizeOptions(item)
  if (!opts.length) return ""
  const mine = item.sizeKind === "custom" ? "" : (sizes[item.sizeKind] ?? "")
  return opts.some((o) => o.value === mine) ? mine : ""
}

/** "Own sizes" typed by an admin: "S, M, L" or one per line. */
export const parseSizeList = (s: string) =>
  [...new Set(s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean))].slice(0, 40).map((x) => x.slice(0, 30))

export type WorkwearStatus = "REQUESTED" | "ORDERED" | "GIVEN" | "DECLINED" | "CANCELLED"

export const WORKWEAR_STATUS: Record<WorkwearStatus, [label: string, cls: string]> = {
  REQUESTED: ["Requested", "bg-a2 text-on-a"],
  ORDERED: ["Ordered", "bg-a1 text-on-a"],
  GIVEN: ["Handed over", "bg-a3 text-on-a"],
  DECLINED: ["Declined", "bg-danger-soft text-danger"],
  CANCELLED: ["Cancelled", "bg-bg text-muted-foreground"],
}

/** "2 × Hi-Vis Polo · L" */
export const requestLine = (r: { qty: number; item: string; size: string }) => `${r.qty > 1 ? `${r.qty} × ` : ""}${r.item}${r.size ? ` · ${r.size}` : ""}`

/** Where an item's photo is served; v changes with the photo so browsers don't keep an old one. */
export const photoUrl = (it: { id: string; photoAt: Date | null }) => (it.photoAt ? `/api/workwear/items/${it.id}/photo?v=${it.photoAt.getTime()}` : null)

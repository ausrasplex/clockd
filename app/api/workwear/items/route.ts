import { revalidatePath } from "next/cache"
import { apiCan } from "@/lib/admin-api"
import { db } from "@/lib/db"
import { titleCase } from "@/lib/names"
import { SIZE_KINDS, parseSizeList } from "@/lib/workwear"
import { itemPhoto } from "@/lib/workwear-photo"

/**
 * Adds or changes a workwear item (admins). A route rather than a server action so phone photos (often 3–6 MB) fit.
 * Form: id (to change one), name, category, description, sizeKind, sizes, maxQty, photo (a file), removePhoto.
 */
export async function POST(req: Request) {
  if (!(await apiCan("workwear", "items"))) return Response.json({ error: "You can't change workwear items." }, { status: 403 })
  const f = await req.formData().catch(() => null)
  if (!f) return Response.json({ error: "That didn't come through. Try again." }, { status: 400 })
  const str = (k: string) => String(f.get(k) ?? "").trim()
  const id = str("id")
  const name = str("name").slice(0, 80)
  if (!name) return Response.json({ error: "Give it a name." }, { status: 400 })
  const sizeKind = SIZE_KINDS.some((k) => k.value === str("sizeKind")) ? str("sizeKind") : "none"
  const sizes = sizeKind === "custom" ? parseSizeList(str("sizes")) : []
  if (sizeKind === "custom" && !sizes.length) return Response.json({ error: "Add the sizes it comes in, e.g. S, M, L." }, { status: 400 })
  const maxQty = Math.min(50, Math.max(1, Math.round(Number(str("maxQty")) || 5)))

  const data = {
    name,
    category: titleCase(str("category")).slice(0, 40),
    description: str("description").slice(0, 500),
    sizeKind,
    sizes,
    maxQty,
  } as { name: string; category: string; description: string; sizeKind: string; sizes: string[]; maxQty: number; photo?: Uint8Array<ArrayBuffer> | null; photoAt?: Date | null }
  const photo = f.get("photo")
  if (photo instanceof File && photo.size) {
    try {
      data.photo = new Uint8Array(await itemPhoto(Buffer.from(await photo.arrayBuffer())))
      data.photoAt = new Date()
    } catch (e) {
      return Response.json({ error: e instanceof Error ? e.message : "Couldn't use that photo." }, { status: 400 })
    }
  } else if (str("removePhoto") === "on") {
    data.photo = null
    data.photoAt = null
  }

  if (id) {
    const found = await db.workwearItem.findUnique({ where: { id }, select: { id: true } })
    if (!found) return Response.json({ error: "That item has gone." }, { status: 404 })
    await db.workwearItem.update({ where: { id }, data })
  } else {
    const last = await db.workwearItem.aggregate({ _max: { position: true } })
    await db.workwearItem.create({ data: { ...data, position: (last._max.position ?? 0) + 1 } })
  }
  revalidatePath("/admin/workwear/items")
  revalidatePath("/workwear")
  return Response.json({ ok: id ? "Saved." : `${name} added.` })
}

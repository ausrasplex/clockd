import { apiUser } from "@/lib/admin-api"
import { db } from "@/lib/db"

/** An item's photo, for anyone signed in. The URL changes with the photo (?v=), so it can be kept a long time. */
export async function GET(_: Request, ctx: RouteContext<"/api/workwear/items/[id]/photo">) {
  if (!(await apiUser())) return new Response("Sign in first", { status: 401 })
  const it = await db.workwearItem.findUnique({ where: { id: (await ctx.params).id }, select: { photo: true } })
  if (!it?.photo) return new Response("Not found", { status: 404 })
  return new Response(new Uint8Array(it.photo), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=31536000, immutable" } })
}

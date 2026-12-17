import { apiUser } from "@/lib/admin-api"
import { can } from "@/lib/access"
import { db } from "@/lib/db"
import { downloadName } from "@/lib/claims"
import { readReceiptFile, thumbOf } from "@/lib/receipts/files"

/** A saved receipt's file, for its owner or anyone who can see claims. ?thumb=1 for a small picture (photos only); ?download=1 to save it. */
export async function GET(req: Request, ctx: RouteContext<"/api/receipts/[id]/file">) {
  const me = await apiUser()
  if (!me) return new Response("Sign in first", { status: 401 })
  const r = await db.receipt.findUnique({ where: { id: (await ctx.params).id }, select: { file: true, mime: true, store: true, claim: { select: { userId: true } } } })
  if (!r || (r.claim.userId !== me.id && !can(me, "claims"))) return new Response("Not found", { status: 404 })
  const url = new URL(req.url)
  if (url.searchParams.has("thumb") && r.mime.startsWith("image/")) {
    return new Response(new Uint8Array(await thumbOf(r.file)), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" } })
  }
  const name = downloadName(1, r.store, r.mime === "application/pdf" ? "pdf" : "jpg").slice(3)
  return new Response(new Uint8Array(await readReceiptFile(r.file)), {
    headers: {
      "content-type": r.mime,
      "content-disposition": `${url.searchParams.has("download") ? "attachment" : "inline"}; filename="${name}"`,
      "cache-control": "private, max-age=3600",
    },
  })
}

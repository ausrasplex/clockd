import { apiUser } from "@/lib/admin-api"
import { findUpload, readReceiptFile } from "@/lib/receipts/files"

/** A just-uploaded receipt, for the preview while the form is filled in. */
export async function GET(_: Request, ctx: RouteContext<"/api/receipts/upload/[id]">) {
  if (!(await apiUser())) return new Response("Sign in first", { status: 401 })
  const up = await findUpload((await ctx.params).id)
  if (!up) return new Response("Not found", { status: 404 })
  return new Response(new Uint8Array(await readReceiptFile(up.file)), { headers: { "content-type": up.mime, "cache-control": "private, max-age=3600" } })
}

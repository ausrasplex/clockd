import { db } from "@/lib/db"
import { apiAdmin, fileName } from "@/lib/admin-api"
import { exportJson, specOf } from "@/lib/pdf/layouts"

/** Admins: one layout as a .json file, to keep, share or import elsewhere. */
export async function GET(_: Request, ctx: RouteContext<"/api/pdf-layouts/[id]/export">) {
  if (!(await apiAdmin())) return new Response("Admins only", { status: 403 })
  const { id } = await ctx.params
  const row = await db.pdfLayout.findUnique({ where: { id } })
  if (!row) return new Response("Not found", { status: 404 })
  return new Response(exportJson(specOf(row)), {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="clockd-layout-${fileName(row.name)}.json"` },
  })
}

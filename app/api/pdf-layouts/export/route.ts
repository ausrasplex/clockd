import { apiCan } from "@/lib/admin-api"
import { listLayouts, specOf } from "@/lib/pdf/layouts"

/** Admins: every layout in one .json file (a list); Import takes it back. */
export async function GET() {
  if (!(await apiCan("layouts"))) return new Response("Not allowed", { status: 403 })
  const all = (await listLayouts()).map(specOf)
  return new Response(JSON.stringify(all, null, 2) + "\n", {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": 'attachment; filename="clockd-layouts.json"' },
  })
}

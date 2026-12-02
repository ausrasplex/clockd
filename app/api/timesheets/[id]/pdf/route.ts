import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { fileBase } from "@/lib/email-html"
import { pdfOf } from "@/lib/pdf"
import { loadSheet, totalsOf } from "@/lib/timesheets"

/** The timesheet's PDF: for the person it belongs to, and admins. */
export async function GET(_: Request, ctx: RouteContext<"/api/timesheets/[id]/pdf">) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return new Response("Sign in first", { status: 401 })
  const me = await db.user.findUnique({ where: { id: session.user.id }, select: { id: true, role: true, active: true } })
  const { id } = await ctx.params
  const sheet = await loadSheet(id)
  if (!me?.active || !sheet || (sheet.userId !== me.id && me.role !== "ADMIN")) return new Response("Not found", { status: 404 })
  const pdf = await pdfOf(sheet, await totalsOf(sheet))
  return new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${fileBase(sheet)}.pdf"`,
      "cache-control": "private, no-store",
    },
  })
}

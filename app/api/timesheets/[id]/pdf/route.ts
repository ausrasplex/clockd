import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { fileBase } from "@/lib/email-html"
import { pdfOf } from "@/lib/pdf"
import { loadSheet, totalsOf } from "@/lib/timesheets"

/**
 * The timesheet's PDF: for the person it belongs to, and admins. ?preview=1 opens it in the browser instead of
 * downloading it; one that hasn't been sent yet is marked as a draft.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/timesheets/[id]/pdf">) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return new Response("Sign in first", { status: 401 })
  const me = await db.user.findUnique({ where: { id: session.user.id }, select: { id: true, role: true, active: true } })
  const { id } = await ctx.params
  const sheet = await loadSheet(id)
  if (!me?.active || !sheet || (sheet.userId !== me.id && me.role !== "ADMIN")) return new Response("Not found", { status: 404 })
  const preview = new URL(req.url).searchParams.has("preview")
  const draft = sheet.status !== "SENT"
  const pdf = await pdfOf(
    sheet,
    await totalsOf(sheet),
    draft ? { tone: "draft", text: "PREVIEW · not sent yet. This is what payroll will get when you press Send Timesheet." } : undefined
  )
  return new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `${preview ? "inline" : "attachment"}; filename="${fileBase(sheet)}.pdf"`,
      "cache-control": "private, no-store",
    },
  })
}

import { db } from "@/lib/db"
import { feedFor } from "@/lib/ical"
import { can, meFor } from "@/lib/access"

/**
 * A person's calendar link: /api/ical/<token>.ics. Calendar apps fetch it without signing in, so the token in the
 * link is the key; Reset Link on the Me page makes a new one and this one stops working.
 */
export async function GET(_: Request, ctx: RouteContext<"/api/ical/[token]">) {
  const { token } = await ctx.params
  const key = token.replace(/\.ics$/i, "")
  if (!/^[A-Za-z0-9_-]{20,}$/.test(key)) return new Response("Not found", { status: 404 })
  const user = await db.user.findUnique({ where: { icalToken: key }, select: { id: true, name: true, active: true, createdAt: true } })
  const me = user?.active ? await meFor(user.id) : null
  if (!user || !me) return new Response("Not found", { status: 404 })
  return new Response(await feedFor({ ...user, seesAll: can(me, "timesheets") }), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'inline; filename="clockd.ics"',
      "cache-control": "private, no-cache",
    },
  })
}

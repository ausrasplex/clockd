import "server-only"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"

/** For API routes: the signed-in admin, or null. */
export async function apiAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  const me = await db.user.findUnique({ where: { id: session.user.id }, select: { id: true, role: true, active: true } })
  return me?.active && me.role === "ADMIN" ? me : null
}

export const fileName = (s: string) => s.trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "layout"

/** For API routes: the signed-in, switched-on person, or null. */
export async function apiUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  const me = await db.user.findUnique({ where: { id: session.user.id }, select: { id: true, role: true, active: true } })
  return me?.active ? me : null
}

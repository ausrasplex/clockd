import "server-only"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { meFor } from "@/lib/access"
import { allows, type AreaKey } from "@/lib/roles"

/** For API routes: the signed-in, switched-on person and their permissions, or null. */
export async function apiUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  return meFor(session.user.id)
}

/** For API routes: the signed-in person if they may use this admin area (at this level), or null. */
export async function apiCan(area: AreaKey, level?: string) {
  const me = await apiUser()
  return me && allows(me.perms, area, level) ? me : null
}

export const fileName = (s: string) => s.trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "layout"

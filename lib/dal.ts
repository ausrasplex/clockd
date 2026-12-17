import "server-only"
import { cache } from "react"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { meFor, type Me } from "@/lib/access"
import { allows, type AreaKey } from "@/lib/roles"

// Every page and action gets the signed-in person through these, so the role checks live in one place.

export { can, isAdmin, type Me } from "@/lib/access"

/** The signed-in session, or null. Read once per request. */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }))

/** The signed-in person and what they may do, fresh from the database (so a role change or switch-off applies at once). */
export const requireUser = cache(async (): Promise<Me> => {
  const session = await getSession()
  if (!session) redirect("/signin")
  const me = await meFor(session.user.id)
  if (!me) redirect("/signin?off=1")
  return me
})

/** Admins only (Roles, and making admins). Pages send others home; actions throw. */
export async function requireAdmin(): Promise<Me> {
  const me = await requireUser()
  if (me.role !== "ADMIN") redirect("/")
  return me
}

/**
 * An admin area: admins, and people whose custom role reaches this level (any level when left out). Pages send
 * others home; actions throw.
 */
export async function requirePerm(area: AreaKey, level?: string): Promise<Me> {
  const me = await requireUser()
  if (!allows(me.perms, area, level)) redirect("/")
  return me
}

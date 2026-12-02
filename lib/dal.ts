import "server-only"
import { cache } from "react"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"

// Every page and action gets the signed-in person through these, so the role checks live in one place.

/** The signed-in session, or null. Read once per request. */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }))

export type Me = { id: string; name: string; email: string; role: "ADMIN" | "WORKER" }

/** The signed-in person, fresh from the database (so a role change or switch-off applies at once). */
export const requireUser = cache(async (): Promise<Me> => {
  const session = await getSession()
  if (!session) redirect("/signin")
  const user = await db.user.findUnique({ where: { id: session.user.id }, select: { id: true, name: true, email: true, role: true, active: true } })
  if (!user || !user.active) redirect("/signin?off=1")
  return { id: user.id, name: user.name, email: user.email, role: user.role }
})

/** Admins only. Pages send others home; actions throw. */
export async function requireAdmin(): Promise<Me> {
  const me = await requireUser()
  if (me.role !== "ADMIN") redirect("/")
  return me
}

export const isAdmin = (me: Me) => me.role === "ADMIN"

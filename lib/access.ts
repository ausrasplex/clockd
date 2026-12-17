import "server-only"
import { db } from "@/lib/db"
import { ALL_PERMS, allows, cleanPerms, type AreaKey, type Perms } from "@/lib/roles"

// Who someone is and what they may do, read fresh from the database (so a role change or switch-off applies at once).
// lib/dal.ts uses it for pages and actions, lib/admin-api.ts for API routes.

export type Me = {
  id: string
  name: string
  email: string
  role: "ADMIN" | "WORKER"
  /** Their custom role, if they have one (never for admins). */
  roleId: string | null
  /** "Admin", "Worker" or the custom role's name. */
  roleName: string
  /** What they may do in the admin areas: everything for admins, the custom role's for others, nothing for workers. */
  perms: Perms
}

/** A switched-on person and their permissions, or null. */
export async function meFor(userId: string): Promise<Me | null> {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, active: true, customRole: { select: { id: true, name: true, perms: true } } },
  })
  if (!u || !u.active) return null
  const admin = u.role === "ADMIN"
  const custom = admin ? null : u.customRole
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    roleId: custom?.id ?? null,
    roleName: admin ? "Admin" : (custom?.name ?? "Worker"),
    perms: admin ? ALL_PERMS : custom ? cleanPerms(custom.perms) : {},
  }
}

export const isAdmin = (me: Pick<Me, "role">) => me.role === "ADMIN"

/** Whether they may see (or, with a level, do) this in an admin area. */
export const can = (me: Pick<Me, "perms">, area: AreaKey, level?: string) => allows(me.perms, area, level)

/** Switched-on people who can do this: every admin, and everyone whose custom role reaches it. For who gets emailed. */
export async function peopleWho(area: AreaKey, level?: string, except?: string) {
  const roles = (await db.customRole.findMany({ select: { id: true, perms: true } })).filter((r) => allows(cleanPerms(r.perms), area, level)).map((r) => r.id)
  return db.user.findMany({
    where: { active: true, ...(except ? { id: { not: except } } : {}), OR: [{ role: "ADMIN" }, ...(roles.length ? [{ role: "WORKER" as const, customRoleId: { in: roles } }] : [])] },
    select: { id: true, email: true, name: true },
  })
}

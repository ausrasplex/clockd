"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/dal"
import { AREAS, ROLE_NAME_MAX, cleanPerms } from "@/lib/roles"
import type { AdminState } from "../actions"

// Roles: admins only. Admin and Worker are built in; these are the ones admins make (lib/roles.ts).

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim()
const done = () => {
  revalidatePath("/admin/roles")
  revalidatePath("/admin/people")
  // everyone's nav follows their role
  revalidatePath("/", "layout")
}

/** New Role (id null) or Edit: a name, a line about it, and a level for each area (perm_<area>: a level, or blank). */
export async function saveRole(id: string | null, _: AdminState, f: FormData): Promise<AdminState> {
  await requireAdmin()
  const name = str(f, "name").replace(/\s+/g, " ").slice(0, ROLE_NAME_MAX)
  if (!name) return { error: "Give the role a name, like Finance or HR." }
  if (["admin", "worker"].includes(name.toLowerCase())) return { error: `${name} is a built-in role. Pick another name.` }
  const clash = await db.customRole.findFirst({ where: { name: { equals: name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) } })
  if (clash) return { error: `There's already a role called ${clash.name}.` }
  const perms = cleanPerms(Object.fromEntries(AREAS.map((a) => [a.key, str(f, `perm_${a.key}`)])))
  const data = { name, description: str(f, "description").slice(0, 160), perms }
  if (id) {
    const r = await db.customRole.updateMany({ where: { id }, data })
    if (!r.count) return { error: "That role has been deleted." }
  } else await db.customRole.create({ data })
  done()
  return { ok: id ? `Saved ${name}. It applies straight away.` : `Made ${name}. Give it to people from People.` }
}

/** Deletes a role. Its people become workers; waiting invites with it join as workers. */
export async function deleteRole(id: string): Promise<AdminState> {
  await requireAdmin()
  const role = await db.customRole.findUnique({ where: { id }, include: { _count: { select: { users: true } } } })
  if (!role) return { error: "That role has already gone." }
  await db.customRole.delete({ where: { id } })
  done()
  const n = role._count.users
  return { ok: n ? `Deleted ${role.name}. ${n === 1 ? "Its 1 person is" : `Its ${n} people are`} now a worker.` : `Deleted ${role.name}.` }
}

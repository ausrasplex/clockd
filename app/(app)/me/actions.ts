"use server"

import { headers } from "next/headers"
import { isAPIError } from "better-auth/api"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/dal"

export type MeState = { error?: string; ok?: string } | undefined

export async function changePassword(_: MeState, f: FormData): Promise<MeState> {
  await requireUser()
  const current = String(f.get("current") ?? "")
  const next = String(f.get("next") ?? "")
  if (next.length < 10) return { error: "Use at least 10 characters for the new password." }
  try {
    await auth.api.changePassword({ body: { currentPassword: current, newPassword: next, revokeOtherSessions: true }, headers: await headers() })
  } catch (e) {
    return { error: isAPIError(e) && e.status === "BAD_REQUEST" ? "Your current password isn't right." : "That didn't work. Try again." }
  }
  return { ok: "Password changed. You've been signed out on other devices." }
}

export async function rename(_: MeState, f: FormData): Promise<MeState> {
  const me = await requireUser()
  const name = String(f.get("name") ?? "").trim().slice(0, 100)
  if (!name) return { error: "Add your name." }
  await db.user.update({ where: { id: me.id }, data: { name } })
  return { ok: "Saved." }
}

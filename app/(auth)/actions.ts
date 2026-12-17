"use server"

import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { isAPIError } from "better-auth/api"
import { hashPassword } from "better-auth/crypto"
import { auth, INVITE_HEADER } from "@/lib/auth"
import { db } from "@/lib/db"
import { findUsableInvite, findUsableReset } from "@/lib/invites"

export type FormState = { error?: string } | undefined

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim()

function message(e: unknown) {
  if (isAPIError(e)) return e.body?.message ?? e.message
  return "That didn't work. Try again."
}

/** Only relative paths, so ?next= can't send people to another site. */
function safeNext(v: string) {
  return v.startsWith("/") && !v.startsWith("//") ? v : "/"
}

export async function signIn(_: FormState, f: FormData): Promise<FormState> {
  try {
    await auth.api.signInEmail({
      body: { email: str(f, "email").toLowerCase(), password: String(f.get("password") ?? "") },
      headers: await headers(),
    })
  } catch (e) {
    return { error: isAPIError(e) && e.status === "UNAUTHORIZED" ? "That email and password don't match." : message(e) }
  }
  redirect(safeNext(str(f, "next")))
}

function checkPassword(f: FormData) {
  const password = String(f.get("password") ?? "")
  if (password.length < 10) return { error: "Use at least 10 characters for the password." }
  return { password }
}

/** First run only: the first account runs Clock'd, so it's an admin (the auth hook refuses this once anyone exists). */
export async function signUpFirst(_: FormState, f: FormData): Promise<FormState> {
  const name = str(f, "name")
  const email = str(f, "email").toLowerCase()
  if (!name) return { error: "Add your name." }
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Enter your email address." }
  const p = checkPassword(f)
  if ("error" in p) return p
  try {
    const res = await auth.api.signUpEmail({ body: { name, email, password: p.password }, headers: await headers() })
    if ((await db.user.count()) === 1) await db.user.update({ where: { id: res.user.id }, data: { role: "ADMIN" } })
  } catch (e) {
    return { error: message(e) }
  }
  redirect("/admin/settings?welcome=1")
}

/** Accepts an emailed invite: creates the account with the invite's email and role (and custom role, if it still exists). */
export async function acceptInvite(token: string, _: FormState, f: FormData): Promise<FormState> {
  const invite = await findUsableInvite(token)
  if (!invite) return { error: "This invite has expired, been cancelled or already been used. Ask an admin for a new one." }
  const name = str(f, "name")
  if (!name) return { error: "Add your name." }
  const p = checkPassword(f)
  if ("error" in p) return p
  if (await db.user.findUnique({ where: { email: invite.email } })) {
    return { error: "There's already an account for this email. Sign in instead." }
  }
  try {
    const h = new Headers(await headers())
    h.set(INVITE_HEADER, token)
    const res = await auth.api.signUpEmail({ body: { name, email: invite.email, password: p.password }, headers: h })
    await db.$transaction([
      db.user.update({ where: { id: res.user.id }, data: { role: invite.role, customRoleId: invite.role === "ADMIN" ? null : invite.customRoleId, emailVerified: true } }),
      db.invite.update({ where: { id: invite.id }, data: { usedAt: new Date() } }),
    ])
  } catch (e) {
    return { error: message(e) }
  }
  redirect("/")
}

/** Sets a new password from an emailed reset link. Signs the account out everywhere. */
export async function resetPassword(token: string, _: FormState, f: FormData): Promise<FormState> {
  const link = await findUsableReset(token)
  if (!link) return { error: "This reset link has expired or has already been used." }
  const p = checkPassword(f)
  if ("error" in p) return p
  if (p.password !== String(f.get("confirm") ?? "")) return { error: "The two passwords don't match." }
  const hash = await hashPassword(p.password)
  await db.$transaction([
    db.resetLink.update({ where: { id: link.id }, data: { usedAt: new Date() } }),
    db.account.updateMany({ where: { userId: link.userId, providerId: "credential" }, data: { password: hash } }),
    db.session.deleteMany({ where: { userId: link.userId } }),
  ])
  redirect("/signin?reset=1")
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() })
  redirect("/signin")
}

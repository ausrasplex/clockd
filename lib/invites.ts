import "server-only"
import { db } from "@/lib/db"
import { hashToken } from "@/lib/tokens"

export const INVITE_DAYS = 7

/** The invite for a token, if it can still be used (not cancelled, expired or used). */
export async function findUsableInvite(token: string) {
  const invite = await db.invite.findUnique({ where: { tokenHash: hashToken(token) }, include: { customRole: { select: { name: true, perms: true } } } })
  if (!invite || invite.usedAt || invite.cancelledAt || invite.expiresAt < new Date()) return null
  return invite
}

/** The password reset link for a token, if it can still be used. */
export async function findUsableReset(token: string) {
  const link = await db.resetLink.findUnique({ where: { tokenHash: hashToken(token) } })
  if (!link || link.usedAt || link.expiresAt < new Date()) return null
  return link
}

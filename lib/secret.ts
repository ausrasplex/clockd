import "server-only"
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"

// Keeps the SMTP password out of the database in plain text: AES-256-GCM with a key made from
// BETTER_AUTH_SECRET. Changing that secret means the SMTP password has to be entered again.

function key() {
  const s = process.env.BETTER_AUTH_SECRET
  if (!s) throw new Error("BETTER_AUTH_SECRET is not set")
  return createHash("sha256").update(`clockd-smtp:${s}`).digest()
}

export function seal(plain: string) {
  if (!plain) return ""
  const iv = randomBytes(12)
  const c = createCipheriv("aes-256-gcm", key(), iv)
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()])
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".")
}

/** The plain text, or null when it can't be opened (the secret changed). */
export function open(sealed: string): string | null {
  if (!sealed) return ""
  try {
    const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64url"))
    const d = createDecipheriv("aes-256-gcm", key(), iv)
    d.setAuthTag(tag)
    return Buffer.concat([d.update(body), d.final()]).toString("utf8")
  } catch {
    return null
  }
}

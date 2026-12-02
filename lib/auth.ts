import "server-only"
import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"
import { db } from "@/lib/db"
import { findUsableInvite } from "@/lib/invites"
import { titleCase } from "@/lib/names"

export const INVITE_HEADER = "x-clockd-invite"

// The address in BETTER_AUTH_URL is trusted automatically. List any other addresses people open Clock'd on
// (e.g. both http://192.168.1.10:3000 and https://clockd.example.com), comma-separated.
const extraOrigins = (process.env.CLOCKD_TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim().replace(/\/$/, ""))
  .filter(Boolean)

export const auth = betterAuth({
  appName: "Clock'd",
  trustedOrigins: extraOrigins,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    // invites arrive by email, which already proves the address
    requireEmailVerification: false,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refreshed daily while in use
  },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "WORKER", input: false },
      active: { type: "boolean", defaultValue: true, input: false },
    },
  },
  // names always start with capitals, however they're typed (sign-up, or an update through Better Auth)
  databaseHooks: {
    user: {
      create: { before: async (user) => ({ data: { ...user, name: titleCase(user.name ?? "") } }) },
      update: { before: async (user) => (typeof user.name === "string" ? { data: { ...user, name: titleCase(user.name) } } : { data: user }) },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Sign-up is open only for the very first account. After that, a valid invite must come with it.
      if (ctx.path === "/sign-up/email") {
        if ((await db.user.count()) === 0) return
        const token = ctx.headers?.get(INVITE_HEADER)
        if (!token || !(await findUsableInvite(token))) {
          throw new APIError("FORBIDDEN", { message: "You need an invite to create an account." })
        }
      }
      // Someone an admin switched off can't sign in
      if (ctx.path === "/sign-in/email") {
        const email = String((ctx.body as { email?: string } | undefined)?.email ?? "").toLowerCase()
        const user = email ? await db.user.findUnique({ where: { email }, select: { active: true } }) : null
        if (user && !user.active) throw new APIError("FORBIDDEN", { message: "This account has been switched off. Ask an admin." })
      }
    }),
  },
  plugins: [nextCookies()], // must be last: lets server actions set the session cookie
})

export type Session = typeof auth.$Infer.Session

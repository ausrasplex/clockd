import { redirect } from "next/navigation"
import { connection } from "next/server"
import { AuthCard } from "@/components/auth-card"
import { db } from "@/lib/db"
import { SignUpForm } from "../forms"

export const metadata = { title: "Set up Clock'd" }

export default async function SignUpPage() {
  await connection() // checked on every visit, not when the app is built
  if ((await db.user.count()) > 0) redirect("/signin")
  return (
    <AuthCard title="Set up Clock'd" sub="The first account is the admin: you'll set where timesheets are emailed and invite everyone else.">
      <SignUpForm />
    </AuthCard>
  )
}

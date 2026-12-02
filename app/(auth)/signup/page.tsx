import { redirect } from "next/navigation"
import { AuthCard } from "@/components/auth-card"
import { db } from "@/lib/db"
import { SignUpForm } from "../forms"

export const metadata = { title: "Set up Clockd" }

export default async function SignUpPage() {
  if ((await db.user.count()) > 0) redirect("/signin")
  return (
    <AuthCard title="Set up Clockd" sub="The first account is the admin: you'll set where timesheets are emailed and invite everyone else.">
      <SignUpForm />
    </AuthCard>
  )
}

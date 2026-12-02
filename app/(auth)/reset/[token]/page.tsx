import Link from "next/link"
import { AuthCard } from "@/components/auth-card"
import { findUsableReset } from "@/lib/invites"
import { ResetForm } from "../../forms"

export const metadata = { title: "New password · Clock'd" }

export default async function ResetPage({ params }: PageProps<"/reset/[token]">) {
  const { token } = await params
  if (!(await findUsableReset(token))) {
    return (
      <AuthCard title="This link can't be used" sub="It has expired or has already been used. Ask an admin for a new one.">
        <Link href="/signin" className="text-center text-sm font-semibold hover:underline">
          Go to sign in
        </Link>
      </AuthCard>
    )
  }
  return (
    <AuthCard title="Choose a new password" sub="You'll be signed out everywhere else.">
      <ResetForm token={token} />
    </AuthCard>
  )
}

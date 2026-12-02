import Link from "next/link"
import { AuthCard } from "@/components/auth-card"
import { findUsableInvite } from "@/lib/invites"
import { InviteForm } from "../../forms"

export const metadata = { title: "Join Clock'd" }

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params
  const invite = await findUsableInvite(token)
  if (!invite) {
    return (
      <AuthCard title="This invite can't be used" sub="It has expired, been cancelled or already been used. Ask your admin to send a new one.">
        <Link href="/signin" className="text-center text-sm font-semibold hover:underline">
          Go to sign in
        </Link>
      </AuthCard>
    )
  }
  return (
    <AuthCard
      title="Join Clock'd"
      sub={invite.role === "ADMIN" ? "You've been invited as an admin: you'll see everyone's timesheets and manage people and settings." : "You've been invited to log your hours and send your timesheets."}
    >
      <InviteForm token={token} email={invite.email} name={invite.name ?? ""} />
    </AuthCard>
  )
}

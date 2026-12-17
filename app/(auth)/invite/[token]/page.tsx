import Link from "next/link"
import { AuthCard } from "@/components/auth-card"
import { findUsableInvite } from "@/lib/invites"
import { AREAS, cleanPerms, rank } from "@/lib/roles"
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
      sub={
        invite.role === "ADMIN"
          ? "You've been invited as an admin: you'll see everyone's timesheets and manage people and settings."
          : invite.customRole
            ? `You've been invited as ${invite.customRole.name}: you'll log your hours and send your timesheets, and help with ${areasOf(invite.customRole.perms)}.`
            : "You've been invited to log your hours and send your timesheets."
      }
    >
      <InviteForm token={token} email={invite.email} name={invite.name ?? ""} />
    </AuthCard>
  )
}

/** "timesheets, leave and workwear": the areas a role reaches, for the welcome line. */
function areasOf(raw: unknown) {
  const perms = cleanPerms(raw)
  const names = AREAS.filter((a) => rank(perms, a.key)).map((a) => a.label.toLowerCase())
  if (!names.length) return "a few extra things"
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

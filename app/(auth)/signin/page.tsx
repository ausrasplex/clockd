import Link from "next/link"
import { AuthCard, Notice } from "@/components/auth-card"
import { db } from "@/lib/db"
import { SignInForm } from "../forms"

export const metadata = { title: "Sign in · Clock'd" }

export default async function SignInPage({ searchParams }: PageProps<"/signin">) {
  const sp = await searchParams
  const next = typeof sp.next === "string" ? sp.next : "/"
  const firstRun = (await db.user.count()) === 0
  return (
    <AuthCard title="Sign in" sub="Log your week. Press Send. Done.">
      {sp.reset ? <Notice>Password changed. Sign in with the new one.</Notice> : null}
      {sp.off ? <Notice>This account has been switched off. Ask an admin.</Notice> : null}
      <SignInForm next={next} />
      <p className="text-center text-[13px] text-muted-foreground">
        {firstRun ? (
          <>
            Setting up?{" "}
            <Link href="/signup" className="font-semibold text-ink hover:underline">
              Create the first account
            </Link>
          </>
        ) : (
          "New here? Ask your admin for an invite. Forgot your password? Ask an admin to send a reset link."
        )}
      </p>
    </AuthCard>
  )
}

import Link from "next/link"
import { LogOut, Shirt } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Initials } from "@/components/shell/initials"
import { requireUser } from "@/lib/dal"
import { signOut } from "@/app/(auth)/actions"
import { NameForm, PasswordForm } from "./forms"
import { CalendarLink } from "./calendar"
import { db } from "@/lib/db"
import { appUrl } from "@/lib/mail"
import { sizesOf } from "@/lib/workwear"
import { SizesForm } from "../workwear/sizes-form"

export const metadata = { title: "Me · Clock'd" }

export default async function MePage() {
  const me = await requireUser()
  const row = await db.user.findUnique({ where: { id: me.id }, select: { icalToken: true, sizes: true } })
  const token = row?.icalToken
  const base = appUrl()
  // Google and Outlook fetch the link from their own servers, so a LAN or localhost address won't work for them
  const host = new URL(base).hostname
  const privateAddress = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host.endsWith(".local") || !host.includes(".")
  return (
    <>
      <PageHeader title="Me" />
      <PageBody className="max-w-[560px]">
        <Panel>
          <div className="flex items-center gap-3">
            <Initials name={me.name} size={52} />
            <span className="flex flex-col">
              <span className="text-lg font-extrabold">{me.name}</span>
              <span className="text-sm text-muted-foreground">
                {me.email} · {me.role === "ADMIN" ? "Admin" : "Worker"}
              </span>
            </span>
          </div>
          <NameForm name={me.name} />
        </Panel>
        <Panel
          title="Clothing sizes"
          action={
            <Button asChild variant="outline" size="xs">
              <Link href="/workwear">
                <Shirt />
                Request Workwear
              </Link>
            </Button>
          }
        >
          <p className="text-[13px] leading-normal text-muted-foreground">Admins use these when ordering your workwear, and they fill in when you request an item.</p>
          <SizesForm sizes={sizesOf(row?.sizes)} />
        </Panel>
        <Panel title="Calendar reminders">
          <p className="text-[13px] leading-normal text-muted-foreground">
            Add your timesheet due dates to your phone&apos;s calendar, with an alert before each one{me.role === "ADMIN" ? ", plus who hasn't sent yet" : ""}.
          </p>
          <CalendarLink url={token ? `${base}/api/ical/${token}.ics` : null} privateAddress={privateAddress} />
        </Panel>
        <Panel title="Password">
          <PasswordForm />
        </Panel>
        <form action={signOut}>
          <Button type="submit" variant="outline" className="w-full">
            <LogOut />
            Sign Out
          </Button>
        </form>
      </PageBody>
    </>
  )
}

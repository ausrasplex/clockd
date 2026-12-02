import { LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Initials } from "@/components/shell/initials"
import { requireUser } from "@/lib/dal"
import { signOut } from "@/app/(auth)/actions"
import { NameForm, PasswordForm } from "./forms"

export const metadata = { title: "Me · Clock'd" }

export default async function MePage() {
  const me = await requireUser()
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
        <Panel title="Password">
          <PasswordForm />
        </Panel>
        <form action={signOut}>
          <Button type="submit" variant="outline" className="w-full">
            <LogOut />
            Sign out
          </Button>
        </form>
      </PageBody>
    </>
  )
}

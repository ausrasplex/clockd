import Link from "next/link"
import { ShieldCheck, UserRound } from "lucide-react"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/dal"
import { AREAS, cleanPerms, permsLine, rank } from "@/lib/roles"
import { deleteRole, saveRole } from "./actions"
import { NewRole, RoleMenu } from "./role-editor"

export const metadata = { title: "Roles · Clock'd" }

export default async function RolesPage() {
  await requireAdmin()
  const [roles, admins, workers] = await Promise.all([
    db.customRole.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { users: { where: { active: true } } } } } }),
    db.user.count({ where: { role: "ADMIN", active: true } }),
    db.user.count({ where: { role: "WORKER", customRoleId: null, active: true } }),
  ])
  const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`

  return (
    <>
      <PageHeader
        title="Roles"
        subtitle="Admin and Worker are built in. Make your own for teams that need part of the admin side: Finance for payroll, HR for leave, Owners for workwear …"
        actions={<NewRole save={saveRole.bind(null, null)} />}
      />
      <PageBody className="max-w-[860px]">
        <Panel title="Built in">
          <ul className="flex flex-col">
            <Row icon={<ShieldCheck className="size-5" />} tone="bg-a1" name="Admin" count={people(admins)} line="Everything, including Roles and making other admins." />
            <Row icon={<UserRound className="size-5" />} tone="bg-a3" name="Worker" count={people(workers)} line="Their own timesheets, leave, receipts and workwear. Nothing of anyone else's." />
          </ul>
        </Panel>

        <Panel title="Your roles" action={roles.length ? <span className="text-xs font-semibold text-muted-foreground">Changes apply straight away</span> : undefined}>
          {roles.length ? (
            <ul className="flex flex-col">
              {roles.map((r) => {
                const perms = cleanPerms(r.perms)
                return (
                  <li key={r.id} className="flex items-start gap-3 border-t border-line py-3.5 first:border-t-0">
                    <span className="flex size-10 flex-none items-center justify-center rounded-[14px] bg-a2 text-on-a">
                      <ShieldCheck className="size-5" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate font-bold">{r.name}</span>
                        <span className="text-xs font-semibold text-muted-foreground">{people(r._count.users)}</span>
                      </span>
                      {r.description ? <span className="text-xs text-muted-foreground">{r.description}</span> : null}
                      <span className="flex flex-wrap gap-1.5 pt-0.5">
                        {AREAS.filter((a) => rank(perms, a.key)).map((a) => (
                          <span key={a.key} className="rounded-full bg-surface2 px-2.5 py-0.5 text-[11px] font-bold">
                            {a.label}
                            {a.levels.length > 1 ? <span className="font-semibold text-muted-foreground"> · {a.levels[rank(perms, a.key) - 1].label.replace(/^\+ /, "+")}</span> : null}
                          </span>
                        ))}
                        {!AREAS.some((a) => rank(perms, a.key)) ? <span className="text-xs text-muted-foreground">{permsLine(perms)}</span> : null}
                      </span>
                    </span>
                    <RoleMenu
                      role={{ id: r.id, name: r.name, description: r.description, perms }}
                      people={r._count.users}
                      save={saveRole.bind(null, r.id)}
                      remove={deleteRole.bind(null, r.id)}
                    />
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No roles of your own yet. Press New Role: there are starting points for Finance, HR and Owners.</p>
          )}
          <p className="text-xs leading-normal text-muted-foreground">
            Give people a role from{" "}
            <Link href="/admin/people" className="font-bold text-ink underline underline-offset-4">
              People
            </Link>
            , or pick it when you invite them. Everyone with a role still logs their own hours. Deleting a role makes its people workers.
          </p>
        </Panel>
      </PageBody>
    </>
  )
}

function Row({ icon, tone, name, count, line }: { icon: React.ReactNode; tone: string; name: string; count: string; line: string }) {
  return (
    <li className="flex items-center gap-3 border-t border-line py-3.5 first:border-t-0">
      <span className={`flex size-10 flex-none items-center justify-center rounded-[14px] text-on-a ${tone}`}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="font-bold">{name}</span>
          <span className="text-xs font-semibold text-muted-foreground">{count}</span>
        </span>
        <span className="text-xs text-muted-foreground">{line}</span>
      </span>
    </li>
  )
}

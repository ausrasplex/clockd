import Link from "next/link"
import { KeyRound, MailX, Send, UserCheck, UserX } from "lucide-react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Initials } from "@/components/shell/initials"
import { db } from "@/lib/db"
import { can, requirePerm } from "@/lib/dal"
import { cleanPerms, permsLine, within } from "@/lib/roles"
import { dateShort, fromDb, hoursLabel, paidMin } from "@/lib/hours"
import { endOf } from "@/lib/timesheets"
import { getSettings, mailReady } from "@/lib/settings"
import { when } from "@/lib/email-html"
import { cancelInvite, invite, resendInvite, sendReset, setActive, setRole } from "../actions"
import { ActionForm, RowMenu, SubmitButton, type MenuAction } from "../forms"
import { PersonMenu, RolePicker, type RoleOption } from "./role-picker"

export const metadata = { title: "People · Clock'd" }

export default async function PeoplePage() {
  const me = await requirePerm("people")
  const manage = can(me, "people", "manage")
  const admin = me.role === "ADMIN"
  const s = await getSettings()
  const [people, invites, roles] = await Promise.all([
    db.user.findMany({
      orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
      include: {
        timesheets: { where: { status: "SENT" }, orderBy: { periodStart: "desc" }, take: 1, select: { periodStart: true, periodDays: true, totalMin: true, leaveMin: true, unpaidMin: true } },
        customRole: { select: { name: true, perms: true } },
      },
    }),
    db.invite.findMany({
      where: { usedAt: null, cancelledAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      include: { createdBy: { select: { id: true, name: true } }, customRole: { select: { name: true, perms: true } } },
    }),
    db.customRole.findMany({ orderBy: { name: "asc" } }),
  ])
  const admins = people.filter((p) => p.role === "ADMIN" && p.active).length

  // the roles this person may hand out: admins any; others Worker and roles no bigger than their own
  const options: RoleOption[] = [
    { value: "WORKER", label: "Worker", hint: "Fills in and sends their own timesheets, leave, receipts and workwear." },
    ...(admin ? [{ value: "ADMIN", label: "Admin", hint: "Everything: everyone's timesheets, people, roles and settings." }] : []),
    ...roles
      .filter((r) => admin || within(cleanPerms(r.perms), me.perms))
      .map((r) => ({ value: `role:${r.id}`, label: r.name, hint: `A worker who can also see or manage: ${permsLine(cleanPerms(r.perms))}.` })),
  ]
  const roleOf = (p: { role: string; customRoleId: string | null }) => (p.role === "ADMIN" ? "ADMIN" : p.customRoleId ? `role:${p.customRoleId}` : "WORKER")
  // whether they may change this person: admins anyone; others workers and smaller roles, never themselves or admins
  const changeable = (p: { id: string; role: string; customRole: { perms: unknown } | null }) =>
    admin || (manage && p.id !== me.id && p.role !== "ADMIN" && within(cleanPerms(p.customRole?.perms), me.perms))

  return (
    <>
      <PageHeader title="People" subtitle={`${people.filter((p) => p.active).length} people · ${admins} ${admins === 1 ? "admin" : "admins"} · ${invites.length} ${invites.length === 1 ? "invite" : "invites"} waiting`} />
      <PageBody>
        <div className="flex flex-wrap items-start gap-5">
          {manage ? (
            <section className="flex flex-[1_1_320px] flex-col gap-3.5 rounded-3xl bg-hero p-5 text-hero-ink">
              <p className="text-xs font-bold tracking-[0.08em] text-a1 uppercase">Invite someone</p>
              <p className="text-xl leading-tight font-extrabold">They get an email with a link to set their password.</p>
              {!mailReady(s) ? <p className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-semibold text-hero-ink">Set up email in Settings first: invites are sent by email.</p> : null}
              <ActionForm action={invite}>
                <label className="flex flex-col gap-1.5 text-xs font-bold text-hero-muted">
                  Email address
                  <Input name="email" type="email" required className="border-0 bg-surface text-ink" />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-bold text-hero-muted">
                  Name (optional)
                  <Input name="name" className="border-0 bg-surface text-ink" />
                </label>
                <RolePicker options={options} />
                <SubmitButton variant="secondary" className="bg-surface text-base font-extrabold text-ink">
                  Send Invite
                </SubmitButton>
                <span className="text-xs text-hero-muted">Links work once and expire after 7 days.</span>
              </ActionForm>
              {admin ? (
                <Link href="/admin/roles" className="self-start text-xs font-bold text-hero-muted underline underline-offset-4 hover:text-hero-ink">
                  {roles.length ? "Change what roles can do" : "Make roles like Finance or HR"}
                </Link>
              ) : null}
            </section>
          ) : null}

          <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-5">
            <Panel title="Waiting to join">
              {invites.length ? (
                <ul className="flex flex-col">
                  {invites.map((i) => (
                    <li key={i.id} className="flex items-center gap-2.5 border-t border-line py-3 first:border-t-0">
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-bold">{i.email}</span>
                          <RoleBadge role={i.role} custom={i.customRole?.name} active />
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Invited {when(i.createdAt)}
                          {i.createdBy ? ` by ${i.createdBy.id === me.id ? "you" : i.createdBy.name}` : ""} · expires {dateShort(fromDb(i.expiresAt))}
                        </span>
                      </span>
                      <RowMenu
                        label={`Options for ${i.email}`}
                        items={
                          admin || (manage && i.role !== "ADMIN" && within(cleanPerms(i.customRole?.perms), me.perms))
                            ? [
                                { label: "Resend Invite", icon: <Send />, run: resendInvite.bind(null, i.id) },
                                { label: "Cancel Invite", icon: <MailX />, run: cancelInvite.bind(null, i.id), danger: true, confirm: `Cancel the invite for ${i.email}? The link stops working.` },
                              ]
                            : []
                        }
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No invites waiting.</p>
              )}
            </Panel>

          </div>
        </div>
        <Panel title="Everyone">
          <ul className="flex flex-col">
            {people.map((p) => {
              const last = p.timesheets[0]
              const you = p.id === me.id
              const may = changeable(p)
              const items: MenuAction[] = !may
                ? []
                : !p.active
                  ? [{ label: "Switch On", icon: <UserCheck />, run: setActive.bind(null, p.id, true) }]
                  : you
                    ? []
                    : [
                        { label: "Reset Password", icon: <KeyRound />, run: sendReset.bind(null, p.id), confirm: `Email ${p.name} a link to set a new password?` },
                        { label: "Switch Off", icon: <UserX />, run: setActive.bind(null, p.id, false), danger: true, confirm: `Switch ${p.name} off? They won't be able to sign in; their timesheets stay.` },
                      ]
              return (
                <li key={p.id} className={cn("flex items-center gap-2.5 border-t border-line py-3 first:border-t-0", !p.active && "opacity-70")}>
                  <Initials name={p.name} size={36} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-bold">
                        {p.name}
                        {you ? " (you)" : ""}
                      </span>
                      <RoleBadge role={p.role} custom={p.customRole?.name} active={p.active} />
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{p.email}</span>
                    <span className="text-xs text-muted-foreground">{last ? `Last timesheet: ending ${dateShort(endOf(last))} · ${hoursLabel(paidMin(last))}` : "No timesheets sent yet"}</span>
                  </span>
                  <PersonMenu
                    label={`Options for ${p.name}`}
                    name={p.name}
                    current={roleOf(p)}
                    // a switched-off person gets a role once they're back on
                    options={may && p.active ? options : null}
                    setRole={setRole.bind(null, p.id)}
                    items={items}
                  />
                </li>
              )
            })}
          </ul>
          <p className="text-xs text-muted-foreground">
            There&apos;s always at least one admin: the last one can&apos;t be given another role or switched off. Switching someone off keeps their timesheets; they just can&apos;t sign in.
          </p>
        </Panel>
      </PageBody>
    </>
  )
}

/** Admin (purple), a custom role (peach) or Worker (lime); red when switched off. */
function RoleBadge({ role, custom, active }: { role: string; custom?: string; active: boolean }) {
  const own = role !== "ADMIN" && custom
  return (
    <span
      className={cn(
        "flex-none rounded-full px-2 py-0.5 text-[11px] font-bold",
        !active ? "bg-danger-soft text-danger" : role === "ADMIN" ? "bg-a1 text-on-a" : own ? "bg-a2 text-on-a" : "bg-a3 text-on-a"
      )}
    >
      {!active ? "Switched off" : role === "ADMIN" ? "Admin" : own ? custom : "Worker"}
    </span>
  )
}

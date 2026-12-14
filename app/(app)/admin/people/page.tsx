import { KeyRound, MailX, Send, ShieldCheck, UserCheck, UserRound, UserX } from "lucide-react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Initials } from "@/components/shell/initials"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/dal"
import { dateShort, fromDb, hoursLabel } from "@/lib/hours"
import { endOf } from "@/lib/timesheets"
import { getSettings, mailReady } from "@/lib/settings"
import { when } from "@/lib/email-html"
import { cancelInvite, invite, resendInvite, sendReset, setActive, setRole } from "../actions"
import { ActionForm, RowMenu, SubmitButton, type MenuAction } from "../forms"
import { RolePicker } from "./role-picker"

export const metadata = { title: "People · Clock'd" }

export default async function PeoplePage() {
  const me = await requireAdmin()
  const s = await getSettings()
  const [people, invites] = await Promise.all([
    db.user.findMany({
      orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
      include: { timesheets: { where: { status: "SENT" }, orderBy: { periodStart: "desc" }, take: 1, select: { periodStart: true, periodDays: true, totalMin: true } } },
    }),
    db.invite.findMany({ where: { usedAt: null, cancelledAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, include: { createdBy: { select: { id: true, name: true } } } }),
  ])
  const admins = people.filter((p) => p.role === "ADMIN" && p.active).length

  return (
    <>
      <PageHeader title="People" subtitle={`${people.filter((p) => p.active).length} people · ${admins} ${admins === 1 ? "admin" : "admins"} · ${invites.length} ${invites.length === 1 ? "invite" : "invites"} waiting`} />
      <PageBody>
        <div className="flex flex-wrap items-start gap-5">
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
              <RolePicker />
              <SubmitButton variant="secondary" className="bg-surface text-base font-extrabold text-ink">
                Send Invite
              </SubmitButton>
              <span className="text-xs text-hero-muted">Links work once and expire after 7 days.</span>
            </ActionForm>
          </section>

          <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-5">
            <Panel title="Waiting to join">
              {invites.length ? (
                <ul className="flex flex-col">
                  {invites.map((i) => (
                    <li key={i.id} className="flex items-center gap-2.5 border-t border-line py-3 first:border-t-0">
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-bold">{i.email}</span>
                          <RoleBadge role={i.role} active />
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Invited {when(i.createdAt)}
                          {i.createdBy ? ` by ${i.createdBy.id === me.id ? "you" : i.createdBy.name}` : ""} · expires {dateShort(fromDb(i.expiresAt))}
                        </span>
                      </span>
                      <RowMenu
                        label={`Options for ${i.email}`}
                        items={[
                          { label: "Resend Invite", icon: <Send />, run: resendInvite.bind(null, i.id) },
                          { label: "Cancel Invite", icon: <MailX />, run: cancelInvite.bind(null, i.id), danger: true, confirm: `Cancel the invite for ${i.email}? The link stops working.` },
                        ]}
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
              const items: MenuAction[] = p.active
                ? [
                    { label: p.role === "ADMIN" ? "Make Worker" : "Make Admin", icon: p.role === "ADMIN" ? <UserRound /> : <ShieldCheck />, run: setRole.bind(null, p.id, p.role === "ADMIN" ? "WORKER" : "ADMIN") },
                    ...(!you
                      ? [
                          { label: "Reset Password", icon: <KeyRound />, run: sendReset.bind(null, p.id), confirm: `Email ${p.name} a link to set a new password?` },
                          { label: "Switch Off", icon: <UserX />, run: setActive.bind(null, p.id, false), danger: true, confirm: `Switch ${p.name} off? They won't be able to sign in; their timesheets stay.` },
                        ]
                      : []),
                  ]
                : [{ label: "Switch On", icon: <UserCheck />, run: setActive.bind(null, p.id, true) }]
              return (
                <li key={p.id} className={cn("flex items-center gap-2.5 border-t border-line py-3 first:border-t-0", !p.active && "opacity-70")}>
                  <Initials name={p.name} size={36} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-bold">
                        {p.name}
                        {you ? " (you)" : ""}
                      </span>
                      <RoleBadge role={p.role} active={p.active} />
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{p.email}</span>
                    <span className="text-xs text-muted-foreground">{last ? `Last timesheet: ending ${dateShort(endOf(last))} · ${hoursLabel(last.totalMin)}` : "No timesheets sent yet"}</span>
                  </span>
                  <RowMenu label={`Options for ${p.name}`} items={items} />
                </li>
              )
            })}
          </ul>
          <p className="text-xs text-muted-foreground">
            There&apos;s always at least one admin: the last one can&apos;t be made a worker or switched off. Switching someone off keeps their timesheets; they just can&apos;t sign in.
          </p>
        </Panel>
      </PageBody>
    </>
  )
}

function RoleBadge({ role, active }: { role: string; active: boolean }) {
  return (
    <span
      className={cn(
        "flex-none rounded-full px-2 py-0.5 text-[11px] font-bold",
        !active ? "bg-danger-soft text-danger" : role === "ADMIN" ? "bg-a1 text-on-a" : "bg-a3 text-on-a"
      )}
    >
      {!active ? "Switched off" : role === "ADMIN" ? "Admin" : "Worker"}
    </span>
  )
}

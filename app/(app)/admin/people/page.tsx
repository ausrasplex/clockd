import { Mail } from "lucide-react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Initials } from "@/components/shell/initials"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/dal"
import { dateShort, fromDb, hoursLabel, weekEnding } from "@/lib/hours"
import { getSettings, mailReady } from "@/lib/settings"
import { when } from "@/lib/email-html"
import { cancelInvite, invite, resendInvite, sendReset, setActive, setRole } from "../actions"
import { ActionButton, ActionForm, SubmitButton } from "../forms"
import { RolePicker } from "./role-picker"

export const metadata = { title: "People · Clockd" }

export default async function PeoplePage() {
  const me = await requireAdmin()
  const s = await getSettings()
  const [people, invites] = await Promise.all([
    db.user.findMany({
      orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
      include: { timesheets: { where: { status: "SENT" }, orderBy: { weekStart: "desc" }, take: 1, select: { weekStart: true, totalMin: true } } },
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
                Send invite
              </SubmitButton>
              <span className="text-xs text-hero-muted">Links work once and expire after 7 days.</span>
            </ActionForm>
          </section>

          <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-5">
            <Panel title="Waiting to join">
              {invites.length ? (
                <ul className="flex flex-col">
                  {invites.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3 first:border-t-0">
                      <span className="flex size-9 flex-none items-center justify-center rounded-full bg-surface2">
                        <Mail className="size-[18px]" />
                      </span>
                      <span className="flex min-w-0 flex-[1_1_200px] flex-col">
                        <span className="truncate font-bold">{i.email}</span>
                        <span className="text-xs text-muted-foreground">
                          Invited {when(i.createdAt)}
                          {i.createdBy ? ` by ${i.createdBy.id === me.id ? "you" : i.createdBy.name}` : ""} · expires {dateShort(fromDb(i.expiresAt))}
                        </span>
                      </span>
                      <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold text-on-a", i.role === "ADMIN" ? "bg-a1" : "bg-a3")}>{i.role === "ADMIN" ? "Admin" : "Worker"}</span>
                      <ActionButton variant="outline" size="xs" run={resendInvite.bind(null, i.id)}>
                        Resend
                      </ActionButton>
                      <ActionButton variant="ghost" size="xs" className="text-danger" run={cancelInvite.bind(null, i.id)}>
                        Cancel
                      </ActionButton>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No invites waiting.</p>
              )}
            </Panel>

            <Panel title="Everyone">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-2 font-bold">Person</th>
                      <th className="px-2 py-2 font-bold">Role</th>
                      <th className="px-2 py-2 font-bold">Last timesheet</th>
                      <th className="py-2 pl-2 text-right font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {people.map((p) => {
                      const last = p.timesheets[0]
                      const you = p.id === me.id
                      return (
                        <tr key={p.id} className="border-t border-line">
                          <td className="py-2.5 pr-2">
                            <span className="flex items-center gap-2.5">
                              <Initials name={p.name} size={34} />
                              <span className="flex min-w-0 flex-col">
                                <span className="font-bold">
                                  {p.name}
                                  {you ? " (you)" : ""}
                                </span>
                                <span className="text-xs text-muted-foreground">{p.email}</span>
                              </span>
                            </span>
                          </td>
                          <td className="px-2 py-2.5">
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-1 text-xs font-bold",
                                !p.active ? "bg-danger-soft text-danger" : p.role === "ADMIN" ? "bg-primary text-primary-foreground" : "bg-bg"
                              )}
                            >
                              {!p.active ? "Switched off" : p.role === "ADMIN" ? "Admin" : "Worker"}
                            </span>
                          </td>
                          <td className="px-2 py-2.5 text-muted-foreground">{last ? `w/e ${dateShort(weekEnding(fromDb(last.weekStart)))} · ${hoursLabel(last.totalMin)}` : "–"}</td>
                          <td className="py-2.5 pl-2">
                            <span className="flex flex-wrap justify-end gap-1">
                              {p.active ? (
                                <>
                                  <ActionButton variant="outline" size="xs" run={setRole.bind(null, p.id, p.role === "ADMIN" ? "WORKER" : "ADMIN")}>
                                    {p.role === "ADMIN" ? "Make worker" : "Make admin"}
                                  </ActionButton>
                                  {!you ? (
                                    <ActionButton variant="ghost" size="xs" run={sendReset.bind(null, p.id)} confirm={`Email ${p.name} a link to set a new password?`}>
                                      Reset password
                                    </ActionButton>
                                  ) : null}
                                  {!you ? (
                                    <ActionButton
                                      variant="ghost"
                                      size="xs"
                                      className="text-danger"
                                      run={setActive.bind(null, p.id, false)}
                                      confirm={`Switch ${p.name} off? They won't be able to sign in; their timesheets stay.`}
                                    >
                                      Switch off
                                    </ActionButton>
                                  ) : null}
                                </>
                              ) : (
                                <ActionButton variant="outline" size="xs" run={setActive.bind(null, p.id, true)}>
                                  Switch on
                                </ActionButton>
                              )}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">
                There&apos;s always at least one admin: the last one can&apos;t be made a worker or switched off. Switching someone off keeps their timesheets; they just can&apos;t sign in.
              </p>
            </Panel>
          </div>
        </div>
      </PageBody>
    </>
  )
}

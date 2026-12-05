import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Initials } from "@/components/shell/initials"
import { Input } from "@/components/ui/input"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/dal"
import { showHours, today, toDb } from "@/lib/hours"
import { leaveTotal } from "@/lib/leave-days"
import { daysOfRequest, leaveSpan } from "@/lib/leave"
import { when } from "@/lib/email-html"
import { ActionButton, ActionForm, SubmitButton } from "../forms"
import { adminCancelLeave, approveLeave, declineLeave } from "../../leave/actions"
import { LeavePill, leaveLine } from "../../leave/leave-row"

export const metadata = { title: "All Leave · Clock'd" }

export default async function AdminLeavePage() {
  await requireAdmin()
  const now = toDb(today())
  const include = { user: { select: { name: true } }, type: { select: { name: true } }, decidedBy: { select: { name: true } } }
  const [pending, coming, recent] = await Promise.all([
    db.leaveRequest.findMany({ where: { status: "PENDING" }, orderBy: { fromDate: "asc" }, include }),
    db.leaveRequest.findMany({ where: { status: "APPROVED", toDate: { gte: now } }, orderBy: { fromDate: "asc" }, include }),
    db.leaveRequest.findMany({ where: { OR: [{ status: { in: ["DECLINED", "CANCELLED"] } }, { status: "APPROVED", toDate: { lt: now } }] }, orderBy: { fromDate: "desc" }, take: 30, include }),
  ])
  const away = coming.filter((r) => daysOfRequest(r).some((d) => d.date <= today() && d.date >= today())).length
  const comingHours = coming.reduce((t, r) => t + leaveTotal(daysOfRequest(r)), 0)

  return (
    <>
      <PageHeader title="All Leave" subtitle="Approve or decline requests, and see who's away. Approved leave goes on their timesheets." />
      <PageBody>
        <Hero eyebrow="Leave" title={pending.length ? `${pending.length} request${pending.length === 1 ? "" : "s"} to decide` : "Nothing waiting"}>
          <Tile tone="a2" label="To decide" value={String(pending.length)} caption={pending.length === 1 ? "request" : "requests"} />
          <Tile tone="a1" label="Away today" value={String(away)} caption={away === 1 ? "person" : "people"} />
          <Tile tone="a3" label="Approved, coming up" value={`${showHours(comingHours)}h`} caption={`${coming.length} booked`} />
        </Hero>

        <Panel title="Waiting for approval">
          {pending.length ? (
            <ul className="flex flex-col">
              {pending.map((r) => (
                <li key={r.id} className="flex flex-col gap-2.5 border-t border-line py-3.5 first:border-t-0">
                  <div className="flex items-center gap-3">
                    <Initials name={r.user.name} size={36} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-bold">
                        {r.user.name} · {r.type.name}
                      </span>
                      <span className="text-xs text-muted-foreground">{leaveLine(leaveSpan(daysOfRequest(r)), daysOfRequest(r))}</span>
                      <span className="text-xs text-muted-foreground">
                        Asked {when(r.createdAt)}
                        {r.note ? ` · “${r.note}”` : ""}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-start gap-2">
                    <ActionButton size="sm" run={approveLeave.bind(null, r.id)}>
                      Approve
                    </ActionButton>
                    <ActionForm action={declineLeave.bind(null, r.id)} className="flex min-w-0 flex-[1_1_240px] flex-row items-start gap-2">
                      <Input name="why" placeholder="Reason (optional)" aria-label="Reason for declining" className="h-9 min-w-0 flex-1 text-sm" />
                      <SubmitButton variant="outline" size="sm">
                        Decline
                      </SubmitButton>
                    </ActionForm>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No requests waiting. Kinds of leave that are approved straight away don&apos;t come here.</p>
          )}
        </Panel>

        <Panel title="Approved, coming up">
          {coming.length ? (
            <ul className="flex flex-col">
              {coming.map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <Initials name={r.user.name} size={36} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-bold">
                      {r.user.name} · {r.type.name}
                    </span>
                    <span className="text-xs text-muted-foreground">{leaveLine(leaveSpan(daysOfRequest(r)), daysOfRequest(r))}</span>
                  </span>
                  <ActionButton
                    variant="ghost"
                    size="sm"
                    className="text-danger"
                    run={adminCancelLeave.bind(null, r.id)}
                    confirm={`Cancel ${r.user.name}'s ${r.type.name.toLowerCase()} for ${leaveSpan(daysOfRequest(r))}? It comes off their unsent timesheets.`}
                  >
                    Cancel
                  </ActionButton>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No approved leave coming up.</p>
          )}
        </Panel>

        {recent.length ? (
          <Panel title="Past, declined and cancelled">
            <ul className="flex flex-col">
              {recent.map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-bold">
                      {r.user.name} · {r.type.name}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {leaveLine(leaveSpan(daysOfRequest(r)), daysOfRequest(r))}
                      {r.decidedBy ? ` · ${r.status === "DECLINED" ? "declined" : "approved"} by ${r.decidedBy.name}` : ""}
                    </span>
                  </span>
                  <LeavePill status={r.status} />
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}
      </PageBody>
    </>
  )
}

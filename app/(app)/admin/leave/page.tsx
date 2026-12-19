import { CalendarX2 } from "lucide-react"
import Link from "next/link"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Initials } from "@/components/shell/initials"
import { db } from "@/lib/db"
import { can, requirePerm } from "@/lib/dal"
import { dateShort, dayShort, showHours, today, toDb } from "@/lib/hours"
import { leaveTotal } from "@/lib/leave-days"
import { daysOfRequest, leaveSpan } from "@/lib/leave"
import { when } from "@/lib/email-html"
import { Button } from "@/components/ui/button"
import { Pick } from "@/components/ui/pick"
import { SmartSearch } from "@/components/smart-search"
import { readQuery } from "@/lib/search-query"
import type { Prisma } from "@/generated/prisma/client"
import { ActionButton, RowMenu } from "../forms"
import { Decide } from "./decide"
import { adminCancelLeave } from "../../leave/actions"
import { LeavePill, leaveLine } from "../../leave/leave-row"

export const metadata = { title: "All Leave · Clock'd" }

export default async function AdminLeavePage({ searchParams }: PageProps<"/admin/leave">) {
  const me = await requirePerm("leave")
  const manage = can(me, "leave", "manage")
  const sp = await searchParams
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "")
  const who = one("who")
  const kind = one("type")
  const q = one("q").trim().slice(0, 120)
  const query = readQuery(q, today(), "near")
  const filtering = Boolean(who || kind || q)
  // narrows the three lists; the hero above stays the whole-company picture. The search: each word in the person,
  // the leave type or a note, and with a date, requests that touch it
  const ci = (v: string) => ({ contains: v, mode: "insensitive" as const })
  const match: Prisma.LeaveRequestWhereInput = {
    ...(who ? { userId: who } : {}),
    ...(kind ? { typeId: kind } : {}),
    AND: [
      ...query.words.map((w) => ({ OR: [{ user: { name: ci(w) } }, { type: { name: ci(w) } }, { note: ci(w) }, { decisionNote: ci(w) }] })),
      ...(query.span ? [{ fromDate: { lte: toDb(query.span.to) }, toDate: { gte: toDb(query.span.from) } }] : []),
    ],
  }

  const now = toDb(today())
  const include = { user: { select: { name: true } }, type: { select: { name: true } }, decidedBy: { select: { name: true } } }
  const [pending, coming, recent, allPending, allComing, people, types] = await Promise.all([
    db.leaveRequest.findMany({ where: { status: "PENDING", ...match }, orderBy: { fromDate: "asc" }, include }),
    db.leaveRequest.findMany({ where: { status: "APPROVED", toDate: { gte: now }, ...match }, orderBy: { fromDate: "asc" }, include }),
    db.leaveRequest.findMany({
      where: { OR: [{ status: { in: ["DECLINED", "CANCELLED"] } }, { status: "APPROVED", toDate: { lt: now } }], ...match },
      orderBy: { fromDate: "desc" },
      take: filtering ? 100 : 30,
      include,
    }),
    filtering ? db.leaveRequest.count({ where: { status: "PENDING" } }) : null,
    filtering ? db.leaveRequest.findMany({ where: { status: "APPROVED", toDate: { gte: now } }, include }) : null,
    db.user.findMany({ where: { leave: { some: {} } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.leaveType.findMany({ orderBy: [{ active: "desc" }, { position: "asc" }, { name: "asc" }], select: { id: true, name: true, active: true } }),
  ])
  const heroComing = allComing ?? coming
  const pendingCount = allPending ?? pending.length
  const awayToday = heroComing.filter((r) => daysOfRequest(r).some((d) => d.date === today()))
  const away = awayToday.length
  // the banner's line: who's away today, or who's next
  const next = heroComing
    .map((r) => ({ r, first: daysOfRequest(r).find((d) => d.date > today())?.date }))
    .filter((x): x is { r: (typeof heroComing)[number]; first: string } => Boolean(x.first))
    .sort((a, b) => a.first.localeCompare(b.first))[0]
  const names = (rs: typeof heroComing) => {
    const n = [...new Set(rs.map((r) => r.user.name))]
    return n.length > 3 ? `${n.slice(0, 2).join(", ")} and ${n.length - 2} more` : n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}` : n[0]
  }
  const awayLine = away
    ? `Away today: ${names(awayToday)}`
    : next
      ? `Nobody away today · next: ${next.r.user.name}, ${dayShort(next.first)} ${dateShort(next.first).split(" ")[1]}`
      : "Nobody away today, and no approved leave coming up"
  const comingHours = heroComing.reduce((t, r) => t + leaveTotal(daysOfRequest(r)), 0)
  const none = "Nothing matches these filters."

  return (
    <>
      <PageHeader title="All Leave" subtitle={manage ? "Approve or decline requests, and see who's away. Approved leave goes on their timesheets." : "Everyone's leave requests, and who's away."} />
      <PageBody>
        <Hero eyebrow="Leave" title={pendingCount ? `${pendingCount} request${pendingCount === 1 ? "" : "s"} to decide` : "Nothing waiting"} line={awayLine}>
          <Tile tone="a2" label="To decide" value={String(pendingCount)} caption={pendingCount === 1 ? "request" : "requests"} />
          <Tile tone="a1" label="Away today" value={String(away)} caption={away === 1 ? "person" : "people"} />
          <Tile tone="a3" label="Approved, coming up" value={`${showHours(comingHours)}h`} caption={`${heroComing.length} booked`} />
        </Hero>

        {/* like All Timesheets and All Claims: phones get Person, Leave type and Filter in thirds */}
        <Panel>
          <form className="grid grid-cols-3 items-center gap-2 sm:flex sm:flex-wrap">
            <SmartSearch
              endpoint="/api/leave/suggest"
              defaultValue={q}
              placeholder="Search people, leave types, notes or dates"
              hint="Search by person, leave type, notes or date"
              examples={["this month", "January", "Annual Leave", "Sick"]}
              className="col-span-3 sm:flex-[1_1_100%]"
            />
            <Pick
              look="pill"
              name="who"
              defaultValue={who}
              aria-label="Person"
              className="w-full justify-center px-2 text-[13px] sm:w-auto sm:justify-between sm:pr-3 sm:pl-4 max-sm:[&>svg]:hidden"
              options={[{ value: "", label: "Everyone" }, ...people.map((p) => ({ value: p.id, label: p.name }))]}
            />
            <Pick
              look="pill"
              name="type"
              defaultValue={kind}
              aria-label="Leave type"
              className="w-full justify-center px-2 text-[13px] sm:w-auto sm:justify-between sm:pr-3 sm:pl-4 max-sm:[&>svg]:hidden"
              options={[{ value: "", label: "All leave" }, ...types.map((t) => ({ value: t.id, label: t.name, group: t.active ? undefined : "No longer offered" }))]}
            />
            <Button type="submit" className="h-11 min-h-11 w-full px-4 sm:w-auto">
              Filter
            </Button>
            {filtering ? (
              <Link href="/admin/leave" className="col-span-3 text-center text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline sm:col-span-1 sm:ml-1">
                Clear filters
              </Link>
            ) : null}
          </form>
          {q ? (
            <p className="text-[13px] text-muted-foreground">
              <b className="text-ink">{pending.length + coming.length + recent.length === 1 ? "1 request" : `${pending.length + coming.length + recent.length} requests`}</b>
              {query.span ? ` touching ${query.span.label}` : ""}
              {query.words.length ? ` matching “${query.text}”` : ""}
            </p>
          ) : null}
        </Panel>

        <Panel title="Waiting for approval">
          {pending.length ? (
            <ul className="flex flex-col">
              {pending.map((r) => (
                <li key={r.id} className="flex flex-col gap-3 border-t border-line py-4 first:border-t-0">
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
                  {manage ? <Decide id={r.id} name={r.user.name} /> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{filtering ? none : <>No requests waiting. Kinds of leave that are approved straight away don&apos;t come here.</>}</p>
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
                  {manage ? (
                    <>
                      <ActionButton
                        variant="destructive"
                        size="sm"
                        className="hidden sm:inline-flex"
                        run={adminCancelLeave.bind(null, r.id)}
                        confirm={`Cancel ${r.user.name}'s ${r.type.name.toLowerCase()} for ${leaveSpan(daysOfRequest(r))}? It comes off their unsent timesheets.`}
                      >
                        Cancel
                      </ActionButton>
                      <span className="sm:hidden">
                        <RowMenu
                          label={`Options for ${r.user.name}'s ${r.type.name}`}
                          items={[
                            {
                              label: "Cancel Leave",
                              icon: <CalendarX2 />,
                              danger: true,
                              run: adminCancelLeave.bind(null, r.id),
                              confirm: `Cancel ${r.user.name}'s ${r.type.name.toLowerCase()} for ${leaveSpan(daysOfRequest(r))}? It comes off their unsent timesheets.`,
                            },
                          ]}
                        />
                      </span>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{filtering ? none : "No approved leave coming up."}</p>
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

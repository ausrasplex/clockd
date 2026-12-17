import Link from "next/link"
import { Shirt, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Hero, Tile } from "@/components/shell/hero"
import { Initials } from "@/components/shell/initials"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Pick } from "@/components/ui/pick"
import { db } from "@/lib/db"
import { can, requirePerm } from "@/lib/dal"
import { when } from "@/lib/email-html"
import { SIZE_FIELDS, photoUrl, requestLine, sizeLabel, sizesOf } from "@/lib/workwear"
import { RowMenu } from "../forms"
import { setRequestStatus } from "../../workwear/actions"
import { RequestPill } from "../../workwear/request-pill"
import { Photo } from "../../workwear/item-card"
import { Decide } from "./decide"

export const metadata = { title: "All Workwear · Clock'd" }

export default async function AdminWorkwearPage({ searchParams }: PageProps<"/admin/workwear">) {
  const me = await requirePerm("workwear")
  const manage = can(me, "workwear", "manage")
  const sp = await searchParams
  const who = typeof sp.who === "string" ? sp.who : ""
  const match = who ? { userId: who } : {}
  const include = { user: { select: { name: true } }, decidedBy: { select: { name: true } }, itemRef: { select: { id: true, photoAt: true } } }

  const [requested, ordered, recent, people, itemCount] = await Promise.all([
    db.workwearRequest.findMany({ where: { status: "REQUESTED", ...match }, orderBy: { createdAt: "asc" }, include }),
    db.workwearRequest.findMany({ where: { status: "ORDERED", ...match }, orderBy: { decidedAt: "asc" }, include }),
    db.workwearRequest.findMany({ where: { status: { in: ["GIVEN", "DECLINED", "CANCELLED"] }, ...match }, orderBy: { updatedAt: "desc" }, take: who ? 100 : 30, include }),
    db.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, sizes: true, sizesAt: true } }),
    db.workwearItem.count({ where: { active: true } }),
  ])
  const shown = who ? people.filter((p) => p.id === who) : people
  const withSizes = people.filter((p) => Object.keys(sizesOf(p.sizes)).length).length
  const thumb = (r: (typeof requested)[number]) => <Photo src={r.itemRef ? photoUrl(r.itemRef) : null} name={r.item} className="size-12 flex-none rounded-xl border border-line" />

  return (
    <>
      <PageHeader
        title="All Workwear"
        subtitle="Everyone's clothing sizes, and the items they've asked for."
        actions={
          can(me, "workwear", "items") ? (
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/workwear/items">
                <Shirt />
                Items ({itemCount})
              </Link>
            </Button>
          ) : null
        }
      />
      <PageBody>
        <Hero eyebrow="Workwear" title={requested.length ? `${requested.length} request${requested.length === 1 ? "" : "s"} to sort out` : "Nothing waiting"}>
          <Tile tone="a2" label="Requested" value={String(requested.length)} caption={requested.length === 1 ? "request" : "requests"} />
          <Tile tone="a1" label="Ordered" value={String(ordered.length)} caption="to hand over" />
          <Tile tone="a3" label="Sizes saved" value={`${withSizes}/${people.length}`} caption="people" />
        </Hero>

        <Panel>
          <form className="flex flex-wrap items-center gap-2">
            <Pick look="pill" name="who" defaultValue={who} aria-label="Person" className="min-w-40 flex-1 sm:flex-none" options={[{ value: "", label: "Everyone" }, ...people.map((p) => ({ value: p.id, label: p.name }))]} />
            <Button type="submit" className="h-11 min-h-11 px-4">
              Filter
            </Button>
            {who ? (
              <Link href="/admin/workwear" className="text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline sm:ml-1">
                Clear filter
              </Link>
            ) : null}
          </form>
        </Panel>

        <Panel title="Requested">
          {requested.length ? (
            <ul className="flex flex-col">
              {requested.map((r) => (
                <li key={r.id} className="flex flex-col gap-3 border-t border-line py-4 first:border-t-0">
                  <div className="flex items-center gap-3">
                    {thumb(r)}
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-bold">{requestLine(r)}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {r.user.name} · asked {when(r.createdAt)}
                        {r.note ? ` · “${r.note}”` : ""}
                      </span>
                    </span>
                  </div>
                  {manage ? <Decide id={r.id} name={r.user.name} status="REQUESTED" /> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{who ? "Nothing requested by them." : "No requests waiting."}</p>
          )}
        </Panel>

        <Panel title="Ordered, to hand over">
          {ordered.length ? (
            <ul className="flex flex-col">
              {ordered.map((r) => (
                <li key={r.id} className="flex flex-col gap-3 border-t border-line py-4 first:border-t-0">
                  <div className="flex items-center gap-3">
                    {thumb(r)}
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-bold">{requestLine(r)}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {r.user.name} · ordered {r.decidedAt ? when(r.decidedAt) : ""}
                        {r.decidedBy ? ` by ${r.decidedBy.name}` : ""}
                      </span>
                    </span>
                  </div>
                  {manage ? <Decide id={r.id} name={r.user.name} status="ORDERED" /> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing ordered and waiting.</p>
          )}
        </Panel>

        <Panel title="Clothing sizes">
          {/* a table on wide screens; a card per person on phones */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-bold">Person</th>
                  {SIZE_FIELDS.map((f) => (
                    <th key={f.key} className="px-2 py-2 font-bold whitespace-nowrap">
                      {f.label.replace(/ \(.*\)$/, "").replace(" & ", "/")}
                    </th>
                  ))}
                  <th className="py-2 pl-2 font-bold">Notes</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => {
                  const s = sizesOf(p.sizes)
                  return (
                    <tr key={p.id} className="border-t border-line align-top">
                      <td className="py-2.5 pr-3 font-bold whitespace-nowrap">{p.name}</td>
                      {SIZE_FIELDS.map((f) => (
                        <td key={f.key} className="px-2 py-2.5 whitespace-nowrap tabular-nums">
                          {s[f.key] ? sizeLabel(f.key, s[f.key]) : <span className="text-muted-foreground">–</span>}
                        </td>
                      ))}
                      <td className="py-2.5 pl-2 text-xs text-muted-foreground">{s.notes ?? ""}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col md:hidden">
            {shown.map((p) => {
              const s = sizesOf(p.sizes)
              const set = SIZE_FIELDS.filter((f) => s[f.key])
              return (
                <li key={p.id} className="flex gap-3 border-t border-line py-3 first:border-t-0">
                  <Initials name={p.name} size={36} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-bold">{p.name}</span>
                    {set.length ? (
                      <span className="flex flex-wrap gap-1.5">
                        {set.map((f) => (
                          <span key={f.key} className="rounded-full bg-surface2 px-2.5 py-1 text-xs font-semibold">
                            <span className="text-muted-foreground">{f.label.replace(/ \(.*\)$/, "")}:</span> {sizeLabel(f.key, s[f.key])}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">No sizes saved yet</span>
                    )}
                    {s.notes ? <span className="text-xs text-muted-foreground">“{s.notes}”</span> : null}
                  </span>
                </li>
              )
            })}
          </ul>
          <p className="text-xs text-muted-foreground">People add their own sizes on Me.</p>
        </Panel>

        {recent.length ? (
          <Panel title="Handed over, declined and cancelled">
            <ul className="flex flex-col">
              {recent.map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-bold">{requestLine(r)}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {r.user.name}
                      {r.status === "CANCELLED" ? " · cancelled by them" : r.decidedBy ? ` · ${r.status === "DECLINED" ? "declined" : "handed over"} by ${r.decidedBy.name}` : ""}
                      {r.decidedAt && r.status !== "CANCELLED" ? `, ${when(r.decidedAt)}` : ""}
                    </span>
                  </span>
                  <RequestPill status={r.status} />
                  {manage && r.status === "DECLINED" ? (
                    <RowMenu label={`Options for ${r.user.name}'s ${r.item}`} items={[{ label: "Move Back to Requested", icon: <Undo2 />, run: setRequestStatus.bind(null, r.id, "REQUESTED", "") }]} />
                  ) : (
                    <span className="size-10 flex-none" />
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}
      </PageBody>
    </>
  )
}

import Link from "next/link"
import { Ruler, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { db } from "@/lib/db"
import { can, requireUser } from "@/lib/dal"
import { when } from "@/lib/email-html"
import { SIZE_FIELDS, defaultSize, photoUrl, requestLine, sizeOptions, sizesOf } from "@/lib/workwear"
import { ActionButton, RowMenu } from "../admin/forms"
import { cancelRequest } from "./actions"
import { ItemCard } from "./item-card"
import { RequestPill } from "./request-pill"

export const metadata = { title: "Workwear · Clock'd" }

export default async function WorkwearPage() {
  const me = await requireUser()
  const [user, items, mine] = await Promise.all([
    db.user.findUnique({ where: { id: me.id }, select: { sizes: true } }),
    db.workwearItem.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], omit: { photo: true } }),
    db.workwearRequest.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" }, take: 60, include: { decidedBy: { select: { name: true } } } }),
  ])
  const sizes = sizesOf(user?.sizes)
  const setCount = SIZE_FIELDS.filter((f) => sizes[f.key]).length
  const open = mine.filter((r) => r.status === "REQUESTED" || r.status === "ORDERED")
  const past = mine.filter((r) => !open.includes(r))

  // the list in the admins' order, under each heading in the order its first item appears
  const groups: { name: string; items: typeof items }[] = []
  for (const it of items) {
    const g = groups.find((x) => x.name === it.category)
    if (g) g.items.push(it)
    else groups.push({ name: it.category, items: [it] })
  }

  return (
    <>
      <PageHeader title="Workwear" subtitle="Ask for clothing and gear. Your sizes on Me fill in for you." />
      <PageBody>
        <Hero
          eyebrow="Your workwear"
          title={open.length ? `${open.length} request${open.length === 1 ? "" : "s"} on the way` : "Nothing on the way"}
          action={
            <Button asChild variant="outline" className="h-12 border-0 bg-white text-[15px] text-ink hover:bg-white/90">
              <Link href="/me">
                <Ruler />
                {setCount ? "Update My Sizes" : "Add My Sizes"}
              </Link>
            </Button>
          }
        >
          <Tile tone="a2" label="Requested" value={String(mine.filter((r) => r.status === "REQUESTED").length)} caption="waiting for an admin" />
          <Tile tone="a1" label="Ordered" value={String(mine.filter((r) => r.status === "ORDERED").length)} caption="on the way" />
          <Tile tone="a3" label="Sizes saved" value={`${setCount}/${SIZE_FIELDS.length}`} caption={setCount ? "on Me" : "add them on Me"} />
        </Hero>

        {groups.length ? (
          groups.map((g) => (
            <Panel key={g.name || "_"} title={g.name || (groups.length > 1 ? "Other" : "Items")}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {g.items.map((it) => (
                  <ItemCard
                    key={it.id}
                    sizesHint={!setCount}
                    item={{ id: it.id, name: it.name, description: it.description, photo: photoUrl(it), sizes: sizeOptions(it), size: defaultSize(it, sizes), maxQty: it.maxQty }}
                  />
                ))}
              </div>
            </Panel>
          ))
        ) : (
          <Panel title="Items">
            <p className="text-sm text-muted-foreground">
              Nothing to request yet.{can(me, "workwear", "items") ? <> Add items in <Link href="/admin/workwear/items" className="font-semibold underline underline-offset-4">Workwear Items</Link>.</> : " Someone needs to add items first."}
            </p>
          </Panel>
        )}

        <Panel title="Your requests">
          {open.length ? (
            <ul className="flex flex-col">
              {open.map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-bold">{requestLine(r)}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      Asked {when(r.createdAt)}
                      {r.note ? ` · “${r.note}”` : ""}
                    </span>
                    {r.decisionNote ? <span className="truncate text-xs text-muted-foreground">Admin: “{r.decisionNote}”</span> : null}
                  </span>
                  <RequestPill status={r.status} />
                  {r.status === "REQUESTED" ? (
                    <>
                      <ActionButton variant="destructive" size="sm" className="hidden sm:inline-flex" run={cancelRequest.bind(null, r.id)} confirm={`Cancel your request for ${requestLine(r)}?`}>
                        Cancel
                      </ActionButton>
                      <span className="sm:hidden">
                        <RowMenu label={`Options for ${r.item}`} items={[{ label: "Cancel Request", icon: <X />, danger: true, run: cancelRequest.bind(null, r.id), confirm: `Cancel your request for ${requestLine(r)}?` }]} />
                      </span>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No open requests. Tap an item above to ask for it.</p>
          )}
        </Panel>

        {past.length ? (
          <Panel title="Handed over, declined and cancelled">
            <ul className="flex flex-col">
              {past.map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-bold">{requestLine(r)}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      Asked {when(r.createdAt)}
                      {r.decidedBy && r.status !== "CANCELLED" ? ` · ${r.status === "DECLINED" ? "declined" : "handed over"} by ${r.decidedBy.name}` : ""}
                      {r.decisionNote ? ` · “${r.decisionNote}”` : ""}
                    </span>
                  </span>
                  <RequestPill status={r.status} />
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}
      </PageBody>
    </>
  )
}

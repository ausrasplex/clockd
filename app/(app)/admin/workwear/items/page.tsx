import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { db } from "@/lib/db"
import { requirePerm } from "@/lib/dal"
import { SIZE_KINDS, photoUrl } from "@/lib/workwear"
import { deleteItem, moveItem, setItemActive } from "../../../workwear/actions"
import { Photo } from "../../../workwear/item-card"
import { AddItem, ItemMenu } from "./item-editor"

export const metadata = { title: "Workwear Items · Clock'd" }

export default async function WorkwearItemsPage() {
  await requirePerm("workwear", "items")
  const items = await db.workwearItem.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }], omit: { photo: true }, include: { _count: { select: { requests: true } } } })
  const categories = [...new Set(items.map((i) => i.category).filter(Boolean))].sort()
  return (
    <>
      <PageHeader
        title="Workwear Items"
        subtitle="What people can request: shirts, pants, boots, PPE… Each item has a photo to go by and says which size it uses."
        back={
          <Button asChild variant="ghost" size="icon-sm" aria-label="Back to All Workwear">
            <Link href="/admin/workwear">
              <ArrowLeft />
            </Link>
          </Button>
        }
        actions={<AddItem categories={categories} />}
      />
      <PageBody className="max-w-[760px]">
        <Panel title="The list" action={<span className="text-xs text-muted-foreground">In the order people see it</span>}>
          {items.length ? (
            <ul className="flex flex-col">
              {items.map((it, i) => (
                <li key={it.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <Photo src={photoUrl(it)} name={it.name} className={`size-14 flex-none rounded-xl border border-line ${it.active ? "" : "opacity-50"}`} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={it.active ? "truncate font-bold" : "truncate font-bold text-muted-foreground line-through"}>{it.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {[
                        it.category,
                        it.sizeKind === "custom" ? it.sizes.join(", ") : SIZE_KINDS.find((k) => k.value === it.sizeKind)?.label,
                        `${it._count.requests} ${it._count.requests === 1 ? "request" : "requests"}`,
                        it.active ? "" : "hidden from the list",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <ItemMenu
                    item={{ id: it.id, name: it.name, category: it.category, description: it.description, sizeKind: it.sizeKind, sizes: it.sizes, maxQty: it.maxQty, photo: photoUrl(it) }}
                    active={it.active}
                    canDelete={!it._count.requests}
                    first={i === 0}
                    last={i === items.length - 1}
                    categories={categories}
                    setActive={setItemActive.bind(null, it.id)}
                    move={moveItem.bind(null, it.id)}
                    remove={deleteItem.bind(null, it.id)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No items yet. Add the shirts, pants, boots and gear people can ask for, with a photo of each.</p>
          )}
        </Panel>
      </PageBody>
    </>
  )
}

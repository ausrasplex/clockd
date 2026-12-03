import Link from "next/link"
import { Download } from "lucide-react"
import type { Prisma } from "@/generated/prisma/client"
import { Button } from "@/components/ui/button"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Initials } from "@/components/shell/initials"
import { ClaimPill } from "@/components/claim-pill"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/dal"
import { showMoney, tileMoney } from "@/lib/money"
import { claimRef } from "@/lib/claims"
import { when } from "@/lib/email-html"
import { receiptsSettings } from "@/lib/receipts/form-data"

export const metadata = { title: "All Claims · Clock'd" }

const STATUS = { open: ["SENT"], back: ["SENT_BACK"], paid: ["PAID"], all: ["SENT", "SENT_BACK", "PAID"] } as const
const sel = "h-11 min-w-0 rounded-md border border-line bg-surface px-3 text-sm font-semibold"

export default async function ClaimsPage({ searchParams }: PageProps<"/admin/claims">) {
  await requireAdmin()
  await receiptsSettings()
  const sp = await searchParams
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "")
  const status = (one("s") in STATUS ? one("s") : "open") as keyof typeof STATUS
  const who = one("who")
  const paid = one("paid")
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1))

  const receiptWhere: Prisma.ReceiptWhereInput | undefined = paid.startsWith("card:")
    ? { cardId: paid.slice(5) }
    : ["CASH", "PERSONAL_CARD", "BUSINESS_CARD"].includes(paid)
      ? { paidWith: paid as "CASH" }
      : undefined
  const where: Prisma.ClaimWhereInput = { status: { in: [...STATUS[status]] }, ...(who ? { userId: who } : {}), ...(receiptWhere ? { receipts: { some: receiptWhere } } : {}) }

  const [claims, people, cards, waiting, monthCards, monthGst, byCard] = await Promise.all([
    db.claim.findMany({ where, orderBy: { sentAt: "desc" }, take: 200, include: { user: { select: { name: true } }, _count: { select: { receipts: true } } } }),
    db.user.findMany({ where: { claims: { some: {} } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.businessCard.findMany({ orderBy: { createdAt: "asc" } }),
    db.claim.aggregate({ where: { status: "SENT" }, _sum: { owedCents: true }, _count: true }),
    db.receipt.aggregate({ where: { paidWith: "BUSINESS_CARD", date: { gte: monthStart }, claim: { status: { in: ["SENT", "PAID"] } } }, _sum: { totalCents: true }, _count: true }),
    db.receipt.aggregate({ where: { date: { gte: monthStart }, claim: { status: { in: ["SENT", "PAID"] } } }, _sum: { gstCents: true } }),
    db.receipt.groupBy({ by: ["cardId", "claimId"], where: { paidWith: "BUSINESS_CARD", date: { gte: monthStart }, claim: { status: { in: ["SENT", "PAID"] } } }, _sum: { totalCents: true }, _count: true }),
  ])
  // business card spending this month, by person and card
  const claimOwners = new Map((await db.claim.findMany({ where: { id: { in: [...new Set(byCard.map((b) => b.claimId))] } }, select: { id: true, user: { select: { name: true } } } })).map((c) => [c.id, c.user.name]))
  const spend = new Map<string, { who: string; card: string; n: number; cents: number }>()
  for (const b of byCard) {
    const who = claimOwners.get(b.claimId) ?? "Someone"
    const card = cards.find((c) => c.id === b.cardId)
    const key = `${who}|${b.cardId}`
    const x = spend.get(key) ?? { who, card: card ? `${card.name} ${card.last4}` : "Business card", n: 0, cents: 0 }
    x.n += b._count
    x.cents += b._sum.totalCents ?? 0
    spend.set(key, x)
  }
  const month = now.toLocaleDateString("en-AU", { month: "long" })

  return (
    <>
      <PageHeader
        title="All Claims"
        subtitle="Receipts everyone has sent. Open one to send it back or mark it paid."
        actions={
          <Button asChild variant="outline" size="sm">
            <a href={`/api/claims/export?${new URLSearchParams({ s: status, who, paid }).toString()}`}>
              <Download />
              Export CSV
            </a>
          </Button>
        }
      />
      <PageBody>
        <Hero eyebrow="Expense claims" title={waiting._count ? `${waiting._count} claim${waiting._count === 1 ? "" : "s"} waiting to be paid` : "Nothing waiting to be paid"}>
          <Tile money tone="a1" label="To pay" value={tileMoney(waiting._sum.owedCents ?? 0)} caption={`${waiting._count} claim${waiting._count === 1 ? "" : "s"}`} href="/admin/claims?s=open" />
          <Tile money tone="a2" label={`Cards · ${month.slice(0, 3)}`} value={tileMoney(monthCards._sum.totalCents ?? 0)} caption={`${monthCards._count} receipt${monthCards._count === 1 ? "" : "s"}`} />
          <Tile money tone="a3" label={`GST · ${month.slice(0, 3)}`} value={tileMoney(monthGst._sum.gstCents ?? 0)} caption="Sent receipts" />
        </Hero>

        <form className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
          <label className="flex min-w-0 flex-col gap-1 text-xs font-bold">
            Status
            <select name="s" defaultValue={status} className={sel}>
              <option value="open">Not paid yet</option>
              <option value="back">Sent back</option>
              <option value="paid">Paid</option>
              <option value="all">All</option>
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-xs font-bold">
            Person
            <select name="who" defaultValue={who} className={sel}>
              <option value="">Everyone</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="col-span-2 flex min-w-0 flex-col gap-1 text-xs font-bold sm:col-span-1">
            Paid with
            <select name="paid" defaultValue={paid} className={sel}>
              <option value="">Any</option>
              <option value="CASH">Cash</option>
              <option value="PERSONAL_CARD">Personal Card</option>
              <option value="BUSINESS_CARD">Business Card (any)</option>
              {cards.map((c) => (
                <option key={c.id} value={`card:${c.id}`}>
                  {c.name} {c.last4}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="outline" className="col-span-2 sm:col-span-1">
            Show
          </Button>
        </form>

        <Panel>
          {claims.length ? (
            <ul className="flex flex-col">
              {claims.map((c) => (
                <li key={c.id} className="border-t border-line first:border-t-0">
                  <Link href={`/admin/claims/${c.id}`} className="lift flex items-center gap-3 py-3">
                    <Initials name={c.user.name} size={36} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-bold">
                        {c.user.name} · {claimRef(c.id)}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {c._count.receipts} receipt{c._count.receipts === 1 ? "" : "s"} ·{" "}
                        {c.status === "PAID" && c.paidAt
                          ? `paid ${c.paidAt.toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" })}${c.paidRef ? ` · ${c.paidRef}` : ""}`
                          : c.status === "SENT_BACK"
                            ? `sent back: “${c.sentBackWhy ?? ""}”`
                            : `sent ${c.sentAt ? when(c.sentAt) : ""}`}
                        {c.cardCents ? ` · ${showMoney(c.cardCents)} on cards` : ""}
                        {c.emailStatus === "FAILED" ? " · email failed" : ""}
                      </span>
                    </span>
                    <ClaimPill status={c.status} className="hidden sm:block" />
                    <span className="flex flex-col items-end">
                      <span className="text-[15px] font-extrabold tabular-nums">{showMoney(c.owedCents)}</span>
                      <ClaimPill status={c.status} className="mt-1 sm:hidden" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No claims match.</p>
          )}
        </Panel>

        {spend.size ? (
          <Panel title={`Business cards · ${month}`}>
            <ul className="flex flex-col">
              {[...spend.values()]
                .sort((a, b) => b.cents - a.cents)
                .map((x) => (
                  <li key={`${x.who}${x.card}`} className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-bold">{x.who}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {x.card} · {x.n} receipt{x.n === 1 ? "" : "s"}
                      </span>
                    </span>
                    <span className="font-extrabold tabular-nums">{showMoney(x.cents)}</span>
                  </li>
                ))}
            </ul>
          </Panel>
        ) : null}
      </PageBody>
    </>
  )
}

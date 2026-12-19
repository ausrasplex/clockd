import Link from "next/link"
import { Download } from "lucide-react"
import type { Prisma } from "@/generated/prisma/client"
import { Button } from "@/components/ui/button"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Initials } from "@/components/shell/initials"
import { ClaimPill } from "@/components/claim-pill"
import { db } from "@/lib/db"
import { requirePerm } from "@/lib/dal"
import { showMoney } from "@/lib/money"
import { claimRef } from "@/lib/claims"
import { when } from "@/lib/email-html"
import { receiptsSettings } from "@/lib/receipts/form-data"
import { Pick } from "@/components/ui/pick"
import { SmartSearch } from "@/components/smart-search"
import { MatchLines } from "@/components/match-lines"
import { readQuery } from "@/lib/search-query"
import { claimMatches, claimMatchLines, claimSearchWhere, SEARCH_RECEIPTS } from "@/lib/claim-search"
import { today } from "@/lib/hours"

export const metadata = { title: "All Claims · Clock'd" }

const STATUS = { open: ["SENT"], back: ["SENT_BACK"], paid: ["PAID"], all: ["SENT", "SENT_BACK", "PAID"] } as const

export default async function ClaimsPage({ searchParams }: PageProps<"/admin/claims">) {
  await requirePerm("claims")
  await receiptsSettings()
  const sp = await searchParams
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "")
  const q = one("q").trim().slice(0, 120)
  const query = readQuery(q, today())
  // a search looks at every status unless one's picked. The form always sends the status, so it also
  // sends what the status was left on by default (sd) and the search it was showing (sq): a new search
  // with the status still on that default looks at every status again.
  const auto = q ? "all" : "open"
  const kept = one("s") in STATUS && !(one("sd") && one("s") === one("sd") && q !== one("sq"))
  const status = (kept ? one("s") : auto) as keyof typeof STATUS
  const defaulted = !kept
  const who = one("who")
  const paid = one("paid")
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1))

  const receiptWhere: Prisma.ReceiptWhereInput | undefined = paid.startsWith("card:")
    ? { cardId: paid.slice(5) }
    : ["CASH", "PERSONAL_CARD", "BUSINESS_CARD"].includes(paid)
      ? { paidWith: paid as "CASH" }
      : undefined
  const where: Prisma.ClaimWhereInput = {
    AND: [{ status: { in: [...STATUS[status]] }, ...(who ? { userId: who } : {}), ...(receiptWhere ? { receipts: { some: receiptWhere } } : {}) }, claimSearchWhere(query)],
  }

  const [claims, people, cards, waiting, monthCards, monthGst, byCard, backCount, paidMonth] = await Promise.all([
    db.claim.findMany({ where, orderBy: { sentAt: "desc" }, take: 200, include: { user: { select: { name: true } }, _count: { select: { receipts: true } }, receipts: SEARCH_RECEIPTS } }).then((cs) => (q ? cs.filter((c) => claimMatches(c, query)) : cs)),
    db.user.findMany({ where: { claims: { some: {} } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.businessCard.findMany({ orderBy: { createdAt: "asc" }, include: { holder: { select: { name: true } } } }),
    db.claim.aggregate({ where: { status: "SENT" }, _sum: { owedCents: true }, _count: true }),
    db.receipt.aggregate({ where: { paidWith: "BUSINESS_CARD", date: { gte: monthStart }, claim: { status: { in: ["SENT", "PAID"] } } }, _sum: { totalCents: true }, _count: true }),
    db.receipt.aggregate({ where: { date: { gte: monthStart }, claim: { status: { in: ["SENT", "PAID"] } } }, _sum: { gstCents: true } }),
    db.receipt.groupBy({ by: ["cardId", "claimId"], where: { paidWith: "BUSINESS_CARD", date: { gte: monthStart }, claim: { status: { in: ["SENT", "PAID"] } } }, _sum: { totalCents: true }, _count: true }),
    db.claim.count({ where: { status: "SENT_BACK" } }),
    db.claim.aggregate({ where: { status: "PAID", paidAt: { gte: monthStart } }, _sum: { owedCents: true }, _count: true }),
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
            <a href={`/api/claims/export?${new URLSearchParams({ s: status, who, paid, ...(q ? { q } : {}) }).toString()}`}>
              <Download />
              Export CSV
            </a>
          </Button>
        }
      />
      <PageBody>
        <Hero
          eyebrow="Expense claims"
          title={waiting._count ? `${waiting._count} claim${waiting._count === 1 ? "" : "s"} waiting to be paid` : "Nothing waiting to be paid"}
          line={`${backCount ? `${backCount} sent back to fix` : "None sent back"} · ${paidMonth._count ? `${paidMonth._count} paid in ${month} (${showMoney(paidMonth._sum.owedCents ?? 0)})` : `none paid yet in ${month}`}`}
        >
          <Tile tone="a1" label="Waiting to be paid" value={showMoney(waiting._sum.owedCents ?? 0)} caption={`${waiting._count} claim${waiting._count === 1 ? "" : "s"}`} href="/admin/claims?s=open" />
          <Tile tone="a2" label={`Business cards · ${month}`} value={showMoney(monthCards._sum.totalCents ?? 0)} caption={`${monthCards._count} receipt${monthCards._count === 1 ? "" : "s"}`} />
          <Tile tone="a3" label={`GST · ${month}`} value={showMoney(monthGst._sum.gstCents ?? 0)} caption="Sent receipts" />
        </Hero>


        <Panel>
          {/* like All Timesheets: phones get Paid with on its own row, then person, status and Filter in thirds */}
          <form className="grid grid-cols-3 items-center gap-2 sm:flex sm:flex-wrap">
            <SmartSearch
              endpoint="/api/claims/suggest"
              defaultValue={q}
              placeholder="Search stores, sites, people, dates or CL-1A2B"
              hint="Search by store, site, category, person or date"
              examples={["17/12", "last month", "Bunnings", "Fuel"]}
              className="col-span-3 sm:flex-[1_1_100%]"
            />
            <Pick
              name="paid"
              defaultValue={paid}
              aria-label="Paid with"
              look="pill"
              className="col-span-3 w-full sm:w-auto"
              options={[
                { value: "", label: "Any payment" },
                { value: "CASH", label: "Cash" },
                { value: "PERSONAL_CARD", label: "Personal Card" },
                { value: "BUSINESS_CARD", label: "Business Card (any)" },
                // each card under who holds it: Shared first, then people A–Z
                ...[...cards]
                  .sort((a, b) => (a.holder ? 1 : 0) - (b.holder ? 1 : 0) || (a.holder?.name ?? "").localeCompare(b.holder?.name ?? ""))
                  .map((c) => ({ value: `card:${c.id}`, label: `${c.name} ${c.last4}${c.hidden ? " (hidden)" : ""}`, group: c.holder?.name ?? "Shared" })),
              ]}
            />
            <Pick
              look="pill"
              name="who"
              defaultValue={who}
              aria-label="Person"
              className="w-full justify-center px-2 text-[13px] sm:w-auto sm:justify-between sm:pr-3 sm:pl-4 max-sm:[&>svg]:hidden"
              options={[{ value: "", label: "Everyone" }, ...people.map((p) => ({ value: p.id, label: p.name }))]}
            />
            {defaulted ? <input type="hidden" name="sd" value={status} /> : null}
            <input type="hidden" name="sq" value={q} />
            <Pick
              look="pill"
              name="s"
              defaultValue={status}
              aria-label="Status"
              className="w-full justify-center px-2 text-[13px] sm:w-auto sm:justify-between sm:pr-3 sm:pl-4 max-sm:[&>svg]:hidden"
              options={[
                { value: "open", label: "Not paid" },
                { value: "back", label: "Sent back" },
                { value: "paid", label: "Paid" },
                { value: "all", label: "Any status" },
              ]}
            />
            <Button type="submit" className="h-11 min-h-11 w-full px-4 sm:w-auto">
              Filter
            </Button>
          </form>
          {q ? (
            <p className="text-[13px] text-muted-foreground">
              <b className="text-ink">{claims.length === 1 ? "1 claim" : `${claims.length} claims`}</b>
              {query.span ? ` with receipts in ${query.span.label}` : ""}
              {query.words.length ? ` matching “${query.text}”` : ""} ·{" "}
              <Link href={`/admin/claims?${new URLSearchParams({ ...(one("s") ? { s: status } : {}), who, paid }).toString()}`} className="font-bold text-ink underline underline-offset-4">
                Clear search
              </Link>
            </p>
          ) : null}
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
                      {q ? <MatchLines lines={claimMatchLines(c, query)} words={query.words} max={3} /> : null}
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
            <p className="text-sm text-muted-foreground">{q ? "No claims match. Try a store, a site, a person, or a date like 17/12." : "No claims match."}</p>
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

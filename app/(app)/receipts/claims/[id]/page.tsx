import { notFound } from "next/navigation"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { ClaimPill } from "@/components/claim-pill"
import { requireUser } from "@/lib/dal"
import { showMoney, tileMoney } from "@/lib/money"
import { claimRef } from "@/lib/claims"
import { claimSpan, loadClaim } from "@/lib/claim-data"
import { when } from "@/lib/email-html"
import { receiptsSettings } from "@/lib/receipts/form-data"
import { ReceiptRow } from "../../receipt-row"
import { BackLink } from "../../back-link"

export const metadata = { title: "Claim · Clock'd" }

export default async function PastClaimPage({ params }: PageProps<"/receipts/claims/[id]">) {
  const me = await requireUser()
  await receiptsSettings()
  const c = await loadClaim((await params).id)
  if (!c || c.userId !== me.id) notFound()
  return (
    <>
      <PageHeader title={`Claim ${claimRef(c.id)}`} back={<BackLink />} actions={<ClaimPill status={c.status} />} />
      <PageBody>
        <Hero
          eyebrow={`Expense claim · ${claimSpan(c)}`}
          title={`${c.receipts.length} receipt${c.receipts.length === 1 ? "" : "s"} · ${showMoney(c.totalCents)}`}
          line={
            c.status === "PAID"
              ? `Paid ${showMoney(c.paidCents ?? c.owedCents)}${c.paidAt ? ` on ${c.paidAt.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}` : ""}${c.paidRef ? ` · ${c.paidRef}` : ""}`
              : c.sentAt
                ? `Sent ${when(c.sentAt)}. Not paid yet.`
                : undefined
          }
        >
          <Tile money tone="a1" label="To reimburse" value={tileMoney(c.owedCents)} />
          <Tile money tone="a2" label="On cards" value={tileMoney(c.cardCents)} />
          <Tile money tone="a3" label="GST" value={tileMoney(c.gstCents)} />
        </Hero>
        <Panel title="Receipts">
          <ul className="flex flex-col">
            {c.receipts.map((r) => (
              <li key={r.id} className="border-t border-line first:border-t-0">
                <a href={`/api/receipts/${r.id}/file`} target="_blank" rel="noopener" className="block">
                  <ReceiptRow r={r} />
                </a>
              </li>
            ))}
          </ul>
        </Panel>
      </PageBody>
    </>
  )
}

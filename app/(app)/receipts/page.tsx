import Link from "next/link"
import { Camera } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/dal"
import { showMoney, showMoneyShort } from "@/lib/money"
import { today, toDb } from "@/lib/hours"
import { claimRef } from "@/lib/claims"
import { when } from "@/lib/email-html"
import { addresses } from "@/lib/mail"
import { receiptsSettings } from "@/lib/receipts/form-data"
import { ClaimPill } from "@/components/claim-pill"
import { ReceiptRow } from "./receipt-row"
import { SendClaim } from "./send-claim"

export const metadata = { title: "Receipts · Clock'd" }

export default async function ReceiptsPage() {
  const me = await requireUser()
  const s = await receiptsSettings()
  const [open, past] = await Promise.all([
    db.claim.findFirst({
      where: { userId: me.id, status: { in: ["SENT_BACK", "DRAFT"] } },
      orderBy: [{ status: "desc" }, { createdAt: "asc" }],
      include: { receipts: { orderBy: [{ date: "asc" }, { createdAt: "asc" }], include: { card: { select: { name: true, last4: true } } } } },
    }),
    db.claim.findMany({ where: { userId: me.id, status: { in: ["SENT", "PAID"] } }, orderBy: { sentAt: "desc" }, take: 50, include: { _count: { select: { receipts: true } } } }),
  ])
  const n = open?.receipts.length ?? 0
  const back = open?.status === "SENT_BACK"

  // the financial year so far (1 July to today), from receipts in claims that have been sent, as on Timesheets
  const now = today()
  const fyStartYear = Number(now.slice(5, 7)) >= 7 ? Number(now.slice(0, 4)) : Number(now.slice(0, 4)) - 1
  const fy = await db.receipt.groupBy({
    by: ["paidWith"],
    where: { date: { gte: toDb(`${fyStartYear}-07-01`) }, claim: { userId: me.id, status: { in: ["SENT", "PAID"] } } },
    _sum: { totalCents: true, gstCents: true },
    _count: { _all: true },
  })
  const sum = (f: (g: (typeof fy)[number]) => boolean, k: "totalCents" | "gstCents" = "totalCents") => fy.filter(f).reduce((t, g) => t + (g._sum[k] ?? 0), 0)
  const fyTotal = sum(() => true)
  const fyOwed = sum((g) => g.paidWith !== "BUSINESS_CARD")
  const fyCards = sum((g) => g.paidWith === "BUSINESS_CARD")
  const fyGst = sum(() => true, "gstCents")
  const fyCount = fy.reduce((t, g) => t + g._count._all, 0)

  return (
    <>
      <PageHeader title="Receipts" subtitle="Snap them as you go, send when you're ready." />
      <PageBody>
        <Hero
          eyebrow={`Financial year ${fyStartYear}–${String(fyStartYear + 1).slice(2)} · so far`}
          title={`${showMoney(fyTotal)} this financial year`}
          line={`From ${fyCount} sent receipt${fyCount === 1 ? "" : "s"} since 1 July ${fyStartYear}`}
          action={
            <div className="flex flex-col gap-2">
              {/* the claim being filled: what Send Claim sends */}
              <div className="flex flex-col gap-0.5 rounded-xl bg-white/10 px-3.5 py-2.5">
                <span className="text-[11px] font-bold tracking-[0.06em] text-a1 uppercase">{back ? "Sent back · needs a change" : "This claim · not sent yet"}</span>
                <span className="text-[15px] font-bold">
                  {n ? `${n} receipt${n === 1 ? "" : "s"} · ${showMoney(open!.totalCents)}` : "No receipts yet"}
                  {n && open!.owedCents !== open!.totalCents ? <span className="font-semibold text-hero-muted"> · {showMoney(open!.owedCents)} to you</span> : null}
                </span>
                {back && open?.sentBackWhy ? <span className="text-[13px] text-hero-muted">“{open.sentBackWhy}”</span> : !n ? <span className="text-[13px] text-hero-muted">Add one with a photo; it&apos;ll read the details for you.</span> : null}
              </div>
              <Button asChild variant="outline" className="h-12 border-0 bg-white text-[15px] text-ink hover:bg-white/90">
                <Link href="/receipts/new">
                  <Camera />
                  Add Receipt
                </Link>
              </Button>
              {open && n ? <SendClaim claimId={open.id} sendTo={addresses(s.claimsTo || s.sendTo).join(", ")} disabled={!n} again={back} /> : null}
            </div>
          }
        >
          <Tile tone="a1" label="To you" value={showMoneyShort(fyOwed)} />
          <Tile tone="a2" label="Business cards" value={showMoneyShort(fyCards)} />
          <Tile tone="a3" label="GST" value={showMoneyShort(fyGst)} />
        </Hero>

        {n ? (
          <Panel title="In this claim">
            <ul className="flex flex-col">
              {open!.receipts.map((r) => (
                <li key={r.id} className="border-t border-line first:border-t-0">
                  <ReceiptRow r={r} href={`/receipts/${r.id}`} />
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}

        <Panel title="Past claims">
          {past.length ? (
            <ul className="flex flex-col">
              {past.map((c) => (
                <li key={c.id} className="border-t border-line first:border-t-0">
                  <Link href={`/receipts/claims/${c.id}`} className="lift flex items-center gap-3 py-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[15px] font-bold">
                        {claimRef(c.id)} · {c._count.receipts} receipt{c._count.receipts === 1 ? "" : "s"}
                      </span>
                      <span className="text-xs text-muted-foreground">{c.status === "PAID" && c.paidAt ? `Paid ${c.paidAt.toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" })}` : `Sent ${c.sentAt ? when(c.sentAt) : ""}`}</span>
                    </span>
                    <ClaimPill status={c.status} />
                    <span className="w-20 text-right text-[15px] font-extrabold tabular-nums">{showMoney(c.owedCents)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Sent claims show up here, with when they were paid.</p>
          )}
        </Panel>
      </PageBody>
    </>
  )
}

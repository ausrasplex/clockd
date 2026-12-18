import { notFound } from "next/navigation"
import { DatePicker } from "@/components/ui/date-picker"
import { ExternalLink } from "lucide-react"
import { Hero, Tile } from "@/components/shell/hero"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Input } from "@/components/ui/input"
import { ClaimPill } from "@/components/claim-pill"
import { can, requirePerm } from "@/lib/dal"
import { appUrl } from "@/lib/mail"
import { plainMoney, showMoney } from "@/lib/money"
import { claimRef } from "@/lib/claims"
import { claimSpan, loadClaim } from "@/lib/claim-data"
import { when } from "@/lib/email-html"
import { today } from "@/lib/hours"
import { receiptsSettings } from "@/lib/receipts/form-data"
import { ReceiptRow } from "../../../receipts/receipt-row"
import { BackLink } from "../../../receipts/back-link"
import { ActionButton, ActionForm, SubmitButton } from "../../forms"
import { cancelLink, markPaid, renewLink, resendClaim, sendBackClaim, unmarkPaid } from "../actions"

export const metadata = { title: "Claim · Clock'd" }

export default async function AdminClaimPage({ params }: PageProps<"/admin/claims/[id]">) {
  const me = await requirePerm("claims")
  const manage = can(me, "claims", "manage")
  await receiptsSettings()
  const c = await loadClaim((await params).id)
  if (!c || c.status === "DRAFT") notFound()
  const linkOk = c.linkToken && c.linkExpires && c.linkExpires > new Date()
  const day = (d: Date) => d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
  return (
    <>
      <PageHeader title={`${c.user.name} · ${claimRef(c.id)}`} back={<BackLink href="/admin/claims" label="Back to All Claims" />} actions={<ClaimPill status={c.status} />} />
      <PageBody>
        {manage && c.emailStatus === "FAILED" ? (
          <section className="flex flex-wrap items-center gap-3 rounded-3xl bg-danger-soft p-5">
            <span className="flex-[1_1_240px] text-sm font-semibold text-danger">The email to accounts failed: {c.emailError}</span>
            <ActionButton run={resendClaim.bind(null, c.id)}>Resend Email</ActionButton>
          </section>
        ) : null}
        <Hero
          eyebrow={`Expense claim · ${claimSpan(c)}`}
          title={`${c.receipts.length} receipt${c.receipts.length === 1 ? "" : "s"} · ${showMoney(c.totalCents)}`}
          line={
            c.status === "PAID"
              ? `Paid ${showMoney(c.paidCents ?? 0)}${c.paidAt ? ` on ${day(c.paidAt)}` : ""}${c.paidRef ? ` · ${c.paidRef}` : ""}`
              : c.status === "SENT_BACK"
                ? `Sent back ${c.sentBackAt ? when(c.sentBackAt) : ""}: “${c.sentBackWhy ?? ""}”`
                : `Sent ${c.sentAt ? when(c.sentAt) : ""}`
          }
        >
          <Tile tone="a1" label="To reimburse" value={showMoney(c.owedCents)} />
          <Tile tone="a2" label="Business cards" value={showMoney(c.cardCents)} />
          <Tile tone="a3" label="GST" value={showMoney(c.gstCents)} />
        </Hero>

        <Panel title="Receipts" action={<span className="text-xs font-semibold text-muted-foreground">{manage ? "Tap one to check or fix it" : "Tap one to open it"}</span>}>
          <ul className="flex flex-col">
            {c.receipts.map((r) => (
              <li key={r.id} className="border-t border-line first:border-t-0">
                <ReceiptRow r={r} href={manage ? `/receipts/${r.id}` : `/api/receipts/${r.id}/file`} />
              </li>
            ))}
          </ul>
        </Panel>

        {manage ? (
          <div className="grid grid-cols-1 gap-4 desk:grid-cols-2">
            {c.status === "SENT" || c.status === "PAID" ? (
              <Panel title={c.status === "PAID" ? "Paid" : "Mark as paid"}>
                <ActionForm action={markPaid.bind(null, c.id)}>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
                      Paid on
                      <DatePicker name="paidAt" defaultValue={c.paidAt ? c.paidAt.toISOString().slice(0, 10) : today()} aria-label="Paid on" required />
                    </label>
                    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
                      Amount
                      <Input name="paidAmount" inputMode="decimal" defaultValue={plainMoney(c.paidCents ?? c.owedCents)} className="px-3 font-extrabold" />
                    </label>
                  </div>
                  <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
                    Reference (optional)
                    <Input name="paidRef" defaultValue={c.paidRef ?? ""} placeholder="e.g. Pay run 4 Dec" />
                  </label>
                  <label className="flex items-center gap-2.5 text-[13px] font-semibold">
                    <input type="checkbox" name="tell" defaultChecked={c.status !== "PAID"} className="size-[18px] accent-primary" />
                    Email {c.user.name.split(" ")[0]} that it&apos;s paid
                  </label>
                  <SubmitButton>{c.status === "PAID" ? "Save" : "Mark Paid"}</SubmitButton>
                  <p className="text-xs text-muted-foreground">Business card receipts don&apos;t need paying back, so they&apos;re left out of the amount.</p>
                </ActionForm>
                {c.status === "PAID" ? (
                  <ActionButton variant="ghost" size="sm" run={unmarkPaid.bind(null, c.id)}>
                    Mark Not Paid
                  </ActionButton>
                ) : null}
              </Panel>
            ) : null}

            {c.status === "SENT" ? (
              <Panel title="Send back">
                <ActionForm action={sendBackClaim.bind(null, c.id)}>
                  <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
                    What needs changing?
                    <Input name="why" placeholder="e.g. The fuel receipt is cut off" />
                  </label>
                  <SubmitButton variant="outline">Send Back</SubmitButton>
                  <p className="text-xs text-muted-foreground">{c.user.name.split(" ")[0]} is emailed, fixes it in Receipts and sends it again.</p>
                </ActionForm>
              </Panel>
            ) : null}

            <Panel title="Link for accounts">
              {linkOk ? (
                <>
                  <a href={`${appUrl()}/c/${c.linkToken}`} target="_blank" rel="noopener" className="flex items-center gap-2 text-sm font-bold break-all">
                    <ExternalLink className="size-4 flex-none" />
                    Open the claim page
                  </a>
                  <p className="text-xs text-muted-foreground">Works until {when(c.linkExpires!)}. Anyone with it can see these receipts.</p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No working link. Make one to share, or Resend Email makes a fresh one.</p>
              )}
              <div className="flex flex-wrap gap-2">
                <ActionButton variant="outline" size="sm" run={renewLink.bind(null, c.id)}>
                  {linkOk ? "New Link" : "Make Link"}
                </ActionButton>
                {linkOk ? (
                  <ActionButton variant="destructive" size="sm" run={cancelLink.bind(null, c.id)} confirm="Cancel this link? It stops working straight away.">
                    Cancel Link
                  </ActionButton>
                ) : null}
                <ActionButton variant="ghost" size="sm" run={resendClaim.bind(null, c.id)}>
                  Resend Email
                </ActionButton>
              </div>
            </Panel>
          </div>
        ) : null}
      </PageBody>
    </>
  )
}

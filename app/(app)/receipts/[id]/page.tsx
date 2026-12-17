import { notFound } from "next/navigation"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { Notice } from "@/components/auth-card"
import { db } from "@/lib/db"
import { can, requireUser } from "@/lib/dal"
import { fromDb } from "@/lib/hours"
import { plainMoney } from "@/lib/money"
import { formOptions } from "@/lib/receipts/form-data"
import { ReceiptForm } from "../receipt-form"
import { BackLink } from "../back-link"

export const metadata = { title: "Receipt · Clock'd" }

export default async function ReceiptPage({ params }: PageProps<"/receipts/[id]">) {
  const me = await requireUser()
  const r = await db.receipt.findUnique({ where: { id: (await params).id }, include: { claim: { select: { id: true, userId: true, status: true } } } })
  // someone else's receipt, or one on a sent claim: for people who manage claims (others see it from the claim)
  const admin = can(me, "claims", "manage")
  if (!r || (r.claim.userId !== me.id && !admin)) notFound()
  const open = r.claim.status === "DRAFT" || r.claim.status === "SENT_BACK"
  if (!open && !admin) notFound()
  const o = await formOptions(r.claim.userId, r.cardId)
  const fromAdmin = admin && r.claim.userId !== me.id
  return (
    <>
      <PageHeader title="Receipt" back={<BackLink href={fromAdmin || !open ? `/admin/claims/${r.claim.id}` : "/receipts"} label="Back" />} />
      <PageBody className="max-w-[640px]">
        {!open ? <Notice>This claim has been sent. Changes here don&apos;t email accounts again; resend it from the claim if they need the update.</Notice> : null}
        <ReceiptForm
          receiptId={r.id}
          initial={{
            store: r.store,
            date: fromDb(r.date),
            total: plainMoney(r.totalCents),
            gst: r.gstCents ? plainMoney(r.gstCents) : "",
            abn: r.abn,
            category: r.category,
            paidWith: r.paidWith,
            cardId: r.cardId ?? "",
            job: r.jobLabel,
            note: r.note,
          }}
          fileUrl={`/api/receipts/${r.id}/file`}
          isPdf={r.mime === "application/pdf"}
          admin={fromAdmin || !open}
          {...o}
        />
      </PageBody>
    </>
  )
}

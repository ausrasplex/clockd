import { PageBody, PageHeader } from "@/components/shell/page-header"
import { requireUser } from "@/lib/dal"
import { blankReceipt, formOptions } from "@/lib/receipts/form-data"
import { ReceiptForm } from "../receipt-form"
import { BackLink } from "../back-link"

export const metadata = { title: "Add Receipt · Clock'd" }

export default async function NewReceiptPage() {
  const me = await requireUser()
  const o = await formOptions(me.id)
  return (
    <>
      <PageHeader title="Add Receipt" back={<BackLink />} />
      <PageBody className="max-w-[640px]">
        <ReceiptForm receiptId={null} initial={blankReceipt()} {...o} />
      </PageBody>
    </>
  )
}

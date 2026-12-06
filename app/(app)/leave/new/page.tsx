import { PageBody, PageHeader } from "@/components/shell/page-header"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/dal"
import { isDateStr, today } from "@/lib/hours"
import { leaveDayMinFor } from "@/lib/leave"
import { BackLink } from "../../receipts/back-link"
import { ApplyForm } from "../apply-form"

export const metadata = { title: "Apply for Leave · Clock'd" }

export default async function ApplyPage({ searchParams }: PageProps<"/leave/new">) {
  const me = await requireUser()
  const sp = await searchParams
  const from = typeof sp.from === "string" && isDateStr(sp.from) ? sp.from : today()
  const [types, dayMin] = await Promise.all([
    db.leaveType.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, autoApprove: true } }),
    leaveDayMinFor(me.id),
  ])
  return (
    <>
      <PageHeader title="Apply for Leave" back={sp.back === "week" ? <BackLink href={`/week?w=${from}`} label="Back to the week" /> : <BackLink href="/leave" label="Back to Leave" />} />
      <PageBody className="max-w-[640px]">
        {types.length ? <ApplyForm types={types} dayMin={dayMin} from={from} backToWeek={sp.back === "week"} /> : <p className="text-sm text-muted-foreground">No kinds of leave are set up yet. Ask an admin to add some in Settings › Leave.</p>}
      </PageBody>
    </>
  )
}

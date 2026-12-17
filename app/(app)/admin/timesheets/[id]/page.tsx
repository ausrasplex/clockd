import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft, Download, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { HistoryList, SheetView } from "@/components/sheet-view"
import { StatusPill } from "@/components/status"
import { Notice } from "@/components/auth-card"
import { db } from "@/lib/db"
import { can, requirePerm } from "@/lib/dal"
import { dateShort } from "@/lib/hours"
import { endOf, loadSheet, totalsOf } from "@/lib/timesheets"
import { resendSheet, sendBack } from "../../actions"
import { ActionButton, ActionForm, SubmitButton } from "../../forms"

export const metadata = { title: "Timesheet · Clock'd" }

export default async function AdminSheetPage({ params, searchParams }: PageProps<"/admin/timesheets/[id]">) {
  const me = await requirePerm("timesheets")
  const manage = can(me, "timesheets", "manage")
  const { id } = await params
  const sp = await searchParams
  const sheet = await loadSheet(id)
  if (!sheet) notFound()
  const t = await totalsOf(sheet)
  const history = await db.history.findMany({ where: { timesheetId: id }, orderBy: { createdAt: "desc" } })
  const sent = sheet.status === "SENT"

  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="outline" size="icon-sm" aria-label="Back to All Timesheets">
            <Link href="/admin">
              <ChevronLeft />
            </Link>
          </Button>
        }
        title={`${sheet.user.name} · ${sheet.periodDays === 14 ? "fortnight ending" : "w/e"} ${dateShort(endOf(sheet))}`}
        subtitle={sheet.user.email}
        actions={<StatusPill sheet={sheet} />}
      />
      <PageBody>
        {sp.saved ? <Notice>Changes saved{sent ? " and the amended copy sent" : ""}.</Notice> : null}
        {sp.back ? <Notice>Sent back. They&apos;ve been told what to fix.</Notice> : null}
        {manage && sent && sheet.emailStatus === "FAILED" ? (
          <section className="flex flex-wrap items-center gap-3 rounded-3xl bg-danger-soft p-5">
            <span className="flex-[1_1_240px] text-sm font-semibold text-danger">The email to payroll failed: {sheet.emailError}</span>
            <ActionButton run={resendSheet.bind(null, sheet.id)}>Resend Email</ActionButton>
          </section>
        ) : null}
        {sheet.status === "SENT_BACK" ? (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">Sent back{sheet.sendBackNote ? `: “${sheet.sendBackNote}”` : ""}. Waiting for them to fix it and send it again.</p>
        ) : null}

        <div className="flex flex-wrap items-start gap-5">
          <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
            <SheetView sheet={sheet} t={t} />
            <div className="flex flex-wrap gap-2">
              {manage ? (
                <Button asChild>
                  <Link href={`/admin/timesheets/${sheet.id}/edit`}>
                    <Pencil />
                    Edit
                  </Link>
                </Button>
              ) : null}
              <Button asChild variant={manage ? "outline" : "default"}>
                <Link href={`/api/timesheets/${sheet.id}/pdf`} prefetch={false}>
                  <Download />
                  PDF
                </Link>
              </Button>
              {manage && sent && sheet.emailStatus !== "FAILED" ? (
                <ActionButton variant="outline" run={resendSheet.bind(null, sheet.id)} confirm="Email this timesheet to payroll again?">
                  Email Payroll Again
                </ActionButton>
              ) : null}
            </div>
          </div>
          <div className="flex flex-[1_1_300px] flex-col gap-5">
            {manage && sent ? (
              <Panel title="Or send it back">
                <p className="text-[13px] leading-normal text-muted-foreground">
                  Unlocks it so {sheet.user.name.split(" ")[0]} can fix it and press Send again. Payroll is told to ignore the first one.
                </p>
                <ActionForm action={sendBack.bind(null, sheet.id)}>
                  <label className="flex flex-col gap-1.5 text-xs font-bold">
                    What needs fixing
                    <Textarea name="note" rows={3} placeholder="e.g. Friday should be on J-2208, not Docklands" required />
                  </label>
                  <SubmitButton variant="destructive">Send Back to {sheet.user.name.split(" ")[0]}</SubmitButton>
                </ActionForm>
              </Panel>
            ) : null}
            <HistoryList items={history} />
          </div>
        </div>
      </PageBody>
    </>
  )
}

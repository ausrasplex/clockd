import Link from "next/link"
import { notFound } from "next/navigation"
import { Check, Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { HistoryList, SheetView } from "@/components/sheet-view"
import { StatusPill } from "@/components/status"
import { BackLink } from "../../receipts/back-link"
import { db } from "@/lib/db"
import { can, requireUser } from "@/lib/dal"
import { fromDb, hoursLabel } from "@/lib/hours"
import { getSettings } from "@/lib/settings"
import { loadSheet, periodNoun, rangeOf, totalsOf, paidOf } from "@/lib/timesheets"

export const metadata = { title: "Timesheet · Clock'd" }

export default async function TimesheetPage({ params, searchParams }: PageProps<"/timesheets/[id]">) {
  const me = await requireUser()
  const { id } = await params
  const sp = await searchParams
  const sheet = await loadSheet(id)
  if (!sheet || (sheet.userId !== me.id && !can(me, "timesheets"))) notFound()
  const t = await totalsOf(sheet)
  const s = await getSettings()
  const history = await db.history.findMany({ where: { timesheetId: id }, orderBy: { createdAt: "desc" } })
  const monday = fromDb(sheet.periodStart)
  const noun = periodNoun(sheet.periodDays)
  const mine = sheet.userId === me.id

  return (
    <>
      <PageHeader
        back={mine ? <BackLink href="/timesheets" label="Back to My Timesheets" /> : <BackLink href="/admin" label="Back to All Timesheets" />}
        title={`${noun} of ${rangeOf(sheet)}`}
        actions={<StatusPill sheet={sheet} />}
      />
      <PageBody className="max-w-[760px]">
        {sp.sent && sheet.status === "SENT" ? (
          sheet.emailStatus === "FAILED" ? (
            <section className="flex flex-col gap-2 rounded-3xl bg-danger-soft p-5 text-danger">
              <p className="text-lg font-extrabold">Saved and locked, but the email didn&apos;t go</p>
              <p className="text-sm">{sheet.emailError} An admin can resend it from Clock&apos;d; you don&apos;t need to do anything.</p>
            </section>
          ) : (
            <section className="flex flex-col gap-2.5 rounded-3xl bg-a3 p-5 text-on-a">
              <span className="flex size-12 items-center justify-center rounded-full bg-hero">
                <Check className="size-6 text-a3" strokeWidth={2.6} />
              </span>
              <p className="text-2xl font-extrabold tracking-[-0.02em]">Timesheet sent</p>
              <p className="text-sm">
                {hoursLabel(paidOf(sheet, t))} for {rangeOf(sheet)} went to {s.sendTo || "payroll"}. It&apos;s locked now; ask your admin if something needs changing.
              </p>
            </section>
          )
        ) : null}
        {sheet.status === "SENT_BACK" && mine ? (
          <section className="flex flex-col gap-2 rounded-3xl bg-danger-soft p-5">
            <p className="font-extrabold text-danger">Sent back{sheet.sendBackNote ? `: “${sheet.sendBackNote}”` : ""}</p>
            <Button asChild>
              <Link href={`/week?w=${monday}`}>Fix and Resend</Link>
            </Button>
          </section>
        ) : null}
        <SheetView sheet={sheet} t={t} />
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/api/timesheets/${sheet.id}/pdf`} prefetch={false}>
              <Download />
              Download PDF
            </Link>
          </Button>
          {mine ? (
            <Button asChild>
              <Link href="/">Back to Home</Link>
            </Button>
          ) : null}
        </div>
        <HistoryList items={history} />
      </PageBody>
    </>
  )
}

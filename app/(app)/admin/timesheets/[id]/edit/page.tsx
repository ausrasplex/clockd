import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { WeekEditor } from "@/components/week/week-editor"
import { requirePerm } from "@/lib/dal"
import { editorSetup } from "@/lib/editor-data"
import { dateShort } from "@/lib/hours"
import { endOf, loadSheet, periodNoun } from "@/lib/timesheets"
import { syncSheetHolidays } from "@/lib/holidays"
import { amendSheet } from "../../../actions"

export const metadata = { title: "Edit timesheet · Clock'd" }

export default async function EditSheetPage({ params }: PageProps<"/admin/timesheets/[id]/edit">) {
  await requirePerm("timesheets", "manage")
  const { id } = await params
  let sheet = await loadSheet(id)
  if (!sheet) notFound()
  if (await syncSheetHolidays(sheet.id)) sheet = (await loadSheet(sheet.id))!
  const setup = await editorSetup(sheet)
  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="outline" size="icon-sm" aria-label="Back">
            <Link href={`/admin/timesheets/${id}`}>
              <ChevronLeft />
            </Link>
          </Button>
        }
        title={`Edit ${sheet.user.name.split(" ")[0]}'s timesheet`}
        subtitle={`${periodNoun(sheet.periodDays)} ending ${dateShort(endOf(sheet), true)} · nothing changes until you press Save changes`}
      />
      <PageBody className="max-w-[640px]">
        <WeekEditor setup={setup} adminSave={amendSheet} />
      </PageBody>
    </>
  )
}

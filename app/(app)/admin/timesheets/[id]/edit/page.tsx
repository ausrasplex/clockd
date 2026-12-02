import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { WeekEditor } from "@/components/week/week-editor"
import { requireAdmin } from "@/lib/dal"
import { editorSetup } from "@/lib/editor-data"
import { dateShort, fromDb, weekEnding } from "@/lib/hours"
import { loadSheet } from "@/lib/timesheets"
import { amendSheet } from "../../../actions"

export const metadata = { title: "Edit timesheet · Clock'd" }

export default async function EditSheetPage({ params }: PageProps<"/admin/timesheets/[id]/edit">) {
  await requireAdmin()
  const { id } = await params
  const sheet = await loadSheet(id)
  if (!sheet) notFound()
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
        subtitle={`Week ending ${dateShort(weekEnding(fromDb(sheet.weekStart)), true)} · nothing changes until you press Save changes`}
      />
      <PageBody className="max-w-[640px]">
        <WeekEditor setup={setup} adminSave={amendSheet} />
      </PageBody>
    </>
  )
}

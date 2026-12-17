import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageBody, PageHeader } from "@/components/shell/page-header"
import { requirePerm } from "@/lib/dal"
import { getSettings, mailReady } from "@/lib/settings"
import { brandOf, templatesOf } from "@/lib/email-templates"
import { sampleTimesheet } from "@/lib/email-preview"
import { EmailStudio } from "./studio"

export const metadata = { title: "Email Templates · Clock'd" }

export default async function EmailsPage() {
  await requirePerm("emails")
  const s = await getSettings()
  const { values } = sampleTimesheet(s)
  return (
    <>
      <PageHeader
        back={
          <Button asChild variant="outline" size="icon-sm" aria-label="Back to Settings">
            <Link href="/admin/settings">
              <ChevronLeft />
            </Link>
          </Button>
        }
        title="Email Templates"
        subtitle="How every email from Clock'd looks and what it says: timesheets and claims to payroll, and notes to people and admins."
      />
      <PageBody className="max-w-[1100px]">
        <EmailStudio
          brand={brandOf(s.emailBrand)}
          saved={templatesOf(s.emailTemplates)}
          timesheetSubject={s.emailSubject}
          timesheetPlaceholders={Object.keys(values)}
          company={{ name: s.companyName.trim(), color: s.brandColor || "#2f86e6", hasLogo: Boolean(s.companyLogo) }}
          mailReady={mailReady(s)}
        />
      </PageBody>
    </>
  )
}

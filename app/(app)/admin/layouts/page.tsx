import Link from "next/link"
import { ChevronLeft, Download, Eye, FileDown } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { db } from "@/lib/db"
import { requirePerm } from "@/lib/dal"
import { getSettings } from "@/lib/settings"
import { listLayouts, specOf } from "@/lib/pdf/layouts"
import { aiInstructions } from "@/lib/pdf/ai"
import type { LayoutSpec } from "@/lib/pdf/spec"
import { ActionButton, ActionForm, SubmitButton } from "../forms"
import { copyLayout, deleteLayout, pickLayout, restoreLayouts, saveCompany } from "./actions"
import { AiDialog, ImportDialog } from "./parts"

export const metadata = { title: "PDF Layouts · Clock'd" }

export default async function LayoutsPage() {
  await requirePerm("layouts")
  const [rows, s, ai] = await Promise.all([listLayouts(), getSettings(), aiInstructions()])
  const anySent = (await db.timesheet.count({ where: { status: "SENT" } })) > 0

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
        title="PDF Layouts"
        subtitle="How timesheets look as a PDF: attached to the payroll email, in Preview PDF and downloads."
        actions={
          <span className="flex flex-wrap gap-2">
            <ImportDialog />
            <Button asChild variant="outline" size="sm">
              <a href="/api/pdf-layouts/export" download>
                <Download />
                Export All
              </a>
            </Button>
            <AiDialog text={ai} />
          </span>
        }
      />
      <PageBody>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 desk:grid-cols-3">
          {rows.map((row) => {
            const spec = specOf(row)
            const inUse = row.id === s.pdfLayoutId
            return (
              <section key={row.id} className={cn("flex flex-col gap-3 rounded-3xl bg-surface p-4", inUse && "ring-2 ring-a1")}>
                <Thumb spec={spec} />
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold">{row.name}</h2>
                    {inUse ? <span className="rounded-full bg-a3 px-2 py-0.5 text-[11px] font-extrabold text-on-a">In use</span> : null}
                    {row.builtIn ? <span className="rounded-full bg-bg px-2 py-0.5 text-[11px] font-bold text-muted-foreground">Built-in</span> : null}
                  </div>
                  <p className="text-[13px] leading-normal text-muted-foreground">{row.description || spec.description || "No description."}</p>
                </div>
                <div className="mt-auto flex flex-wrap gap-1.5">
                  {!inUse ? (
                    <ActionButton size="sm" run={pickLayout.bind(null, row.id)}>
                      Use This
                    </ActionButton>
                  ) : null}
                  <Button asChild variant="outline" size="sm">
                    <a href={`/api/pdf-layouts/${row.id}/preview?sample=1`} target="_blank" rel="noopener">
                      <Eye />
                      Preview
                    </a>
                  </Button>
                  {anySent ? (
                    <Button asChild variant="ghost" size="sm">
                      <a href={`/api/pdf-layouts/${row.id}/preview`} target="_blank" rel="noopener" title="Draw the newest sent timesheet with this layout">
                        With Latest
                      </a>
                    </Button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5 border-t border-line pt-3">
                  <ActionButton variant="ghost" size="xs" run={copyLayout.bind(null, row.id)}>
                    Copy
                  </ActionButton>
                  <Button asChild variant="ghost" size="xs">
                    <a href={`/api/pdf-layouts/${row.id}/export`} download>
                      <FileDown />
                      Export
                    </a>
                  </Button>
                  <ActionButton
                    variant="destructive"
                    size="xs"
                    className="ml-auto"
                    disabled={rows.length <= 1}
                    run={deleteLayout.bind(null, row.id)}
                    confirm={`Delete ${row.name}?${row.builtIn ? " Restore Built-ins brings it back." : " Export it first if you might want it again."}`}
                  >
                    Delete
                  </ActionButton>
                </div>
              </section>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ActionButton variant="ghost" size="sm" run={restoreLayouts}>
            Restore Built-ins
          </ActionButton>
          <span className="text-xs text-muted-foreground">
            Want your own? Press Copy AI Instructions, or read <code className="rounded bg-surface2 px-1">docs/pdf-layouts.md</code> in the repo.
          </span>
        </div>

        <Panel title="On every layout">
          <ActionForm action={saveCompany}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr]">
              <label className="flex flex-col gap-1.5 text-xs font-bold">
                Company name
                <Input name="companyName" defaultValue={s.companyName} placeholder="Company Name Pty Ltd" />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold">
                Company colour
                <span className="flex h-11 items-center gap-2 rounded-md border border-outline bg-surface px-2">
                  <input type="color" name="brandColor" defaultValue={s.brandColor} className="h-8 w-10 cursor-pointer border-0 bg-transparent p-0" />
                  <span className="text-sm font-medium text-muted-foreground">for headings and bands</span>
                </span>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {s.companyLogo && s.logoType ? (
                // eslint-disable-next-line @next/next/no-img-element -- the saved logo, as a data URL
                <img src={`data:${s.logoType};base64,${Buffer.from(s.companyLogo).toString("base64")}`} alt="Company logo" className="h-12 max-w-40 rounded-md bg-surface2 object-contain p-1" />
              ) : null}
              <label className="flex flex-[1_1_220px] flex-col gap-1.5 text-xs font-bold">
                Logo (PNG or JPEG, under 500 KB)
                <input type="file" name="logo" accept="image/png,image/jpeg" className="rounded-md bg-surface2 p-2 text-sm font-medium" />
              </label>
              {s.companyLogo ? (
                <label className="flex items-center gap-2 text-[13px] font-semibold">
                  <input type="checkbox" name="removeLogo" className="size-[18px] accent-primary" />
                  Remove the logo
                </label>
              ) : null}
            </div>
            <label className="flex items-center gap-2.5 text-[13px] font-semibold">
              <input type="checkbox" name="pdfSignatures" defaultChecked={s.pdfSignatures} className="size-[18px] accent-primary" />
              Signature lines (on layouts that have them)
            </label>
            <label className="flex items-center gap-2.5 text-[13px] font-semibold">
              <input type="checkbox" name="pdfJobsPage" defaultChecked={s.pdfJobsPage} className="size-[18px] accent-primary" />
              Add an Hours by Job page
            </label>
            <label className="flex items-center gap-2.5 text-[13px] font-semibold">
              <input type="checkbox" name="pdfNotes" defaultChecked={s.pdfNotes} className="size-[18px] accent-primary" />
              Show day notes and add-ons
            </label>
            <SubmitButton>Save</SubmitButton>
          </ActionForm>
        </Panel>
      </PageBody>
    </>
  )
}

/** A small sketch of a layout, made from its blocks (so imported ones get one too). */
function Thumb({ spec }: { spec: LayoutSpec }) {
  const landscape = spec.page.orientation === "landscape"
  return (
    <div className="flex h-36 items-center justify-center rounded-xl bg-surface2">
      <div className={cn("flex flex-col gap-1 overflow-hidden rounded-[3px] bg-white p-2 shadow-[0_1px_4px_rgba(31,28,59,0.18)]", landscape ? "h-[86px] w-[122px]" : "h-[122px] w-[86px]")} aria-hidden>
        {spec.blocks.slice(0, 7).map((b, i) => {
          switch (b.type) {
            case "card":
              return <span key={i} className="h-5 flex-none rounded-[2px] bg-hero" />
            case "masthead":
              return (
                <span key={i} className="flex flex-none justify-between">
                  <span className="h-2 w-6 rounded-[1px] bg-[#2f86e6]" />
                  <span className="h-3 w-7 rounded-[1px] bg-[#555]" />
                </span>
              )
            case "headline":
              return <span key={i} className="h-2.5 flex-none border-b border-ink" />
            case "fields":
              return <span key={i} className="h-2 flex-none bg-[#e6e6e6]" />
            case "table":
              return (
                <span
                  key={i}
                  className={cn("min-h-6 flex-1 rounded-[1px]", b.grid && "border border-[#777]")}
                  style={{ background: `repeating-linear-gradient(#fff 0 3px, ${b.grid ? "#999" : "#e3e2ec"} 3px 4px)`, borderTop: b.header !== "plain" ? "3px solid #2f86e6" : undefined }}
                />
              )
            case "jobSummary":
              return (
                <span key={i} className="flex flex-none gap-0.5">
                  <span className="h-4 flex-1 rounded-[1px] bg-a1" />
                  <span className="h-4 flex-1 rounded-[1px] bg-a2" />
                  <span className="h-4 flex-1 rounded-[1px] bg-a3" />
                </span>
              )
            case "totals":
              return (
                <span key={i} className="flex flex-none flex-col gap-[2px]">
                  <span className="h-1.5 rounded-[1px] bg-[#efebfe]" />
                  <span className="h-1.5 rounded-[1px] bg-[#fff0dc]" />
                  <span className="h-[2px] bg-ink" />
                </span>
              )
            case "signatures":
              return <span key={i} className="mt-auto h-1.5 flex-none border-b border-dashed border-[#777]" />
            default:
              return null
          }
        })}
      </div>
    </div>
  )
}

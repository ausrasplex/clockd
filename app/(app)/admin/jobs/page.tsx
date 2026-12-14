import { Input } from "@/components/ui/input"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/dal"
import { addJob, archiveJob, deleteJob, editJob } from "../actions"
import { EditJob } from "./edit-job"
import { ActionButton, ActionForm, SubmitButton } from "../forms"

export const metadata = { title: "Jobs & Sites · Clock'd" }

export default async function JobsPage() {
  await requireAdmin()
  const jobs = await db.job.findMany({ orderBy: [{ archivedAt: { sort: "asc", nulls: "first" } }, { code: "asc" }, { name: "asc" }], include: { _count: { select: { entries: true, receipts: true } } } })
  return (
    <>
      <PageHeader title="Jobs & Sites" subtitle="The list people pick from. A job or site typed into a timesheet that isn't here is added when the timesheet is sent." />
      <PageBody className="max-w-[760px]">
        <Panel title="Add a job">
          <ActionForm action={addJob} className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Input name="code" placeholder="Job number, e.g. J-2214" className="flex-[1_1_160px]" />
              <Input name="name" placeholder="Name or site, e.g. 18 Collins St fit-out" className="flex-[2_1_240px]" />
              <SubmitButton>Add</SubmitButton>
            </div>
          </ActionForm>
        </Panel>
        <Panel title="The list">
          {jobs.length ? (
            <ul className="flex flex-col">
              {jobs.map((j) => (
                <li key={j.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={j.archivedAt ? "font-bold text-muted-foreground line-through" : "font-bold"}>{[j.code, j.name].filter(Boolean).join(" · ")}</span>
                    <span className="text-xs text-muted-foreground">
                      {j._count.entries} {j._count.entries === 1 ? "entry" : "entries"}
                      {j._count.receipts ? ` · ${j._count.receipts} ${j._count.receipts === 1 ? "receipt" : "receipts"}` : ""}
                      {j.archivedAt ? " · hidden from the list" : ""}
                    </span>
                  </span>
                  <EditJob code={j.code} name={j.name} action={editJob.bind(null, j.id)} />
                  <ActionButton variant="outline" size="xs" run={archiveJob.bind(null, j.id, !j.archivedAt)}>
                    {j.archivedAt ? "Show Again" : "Hide"}
                  </ActionButton>
                  {j._count.entries || j._count.receipts ? null : (
                    <ActionButton variant="destructive" size="xs" run={deleteJob.bind(null, j.id)} confirm={`Delete ${[j.code, j.name].filter(Boolean).join(" · ")}?`}>
                      Delete
                    </ActionButton>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No jobs yet. Add the jobs and sites people work on.</p>
          )}
        </Panel>
      </PageBody>
    </>
  )
}

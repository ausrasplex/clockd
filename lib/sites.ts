import "server-only"
import { db } from "@/lib/db"
import { jobLabelOf, nameKey, splitJobLabel, titleCase } from "@/lib/names"

type JobRow = { id: string; code: string; name: string }

/** Every way a job can be typed (its number, its name, both), for loose matching. */
function keysOf(j: JobRow) {
  return [jobLabelOf(j), j.name, j.code].filter(Boolean).map(nameKey)
}

/** Finds the job a typed label means, or adds it to Jobs & Sites. */
async function jobFor(label: string, index: Map<string, JobRow>): Promise<JobRow> {
  const key = nameKey(label)
  const split = splitJobLabel(label)
  const found = index.get(key) ?? (split.code ? index.get(nameKey(split.code)) : undefined)
  if (found) return found
  const job = await db.job.create({ data: split, select: { id: true, code: true, name: true } })
  for (const k of keysOf(job)) if (!index.has(k)) index.set(k, job)
  return job
}

async function jobIndex() {
  const jobs = await db.job.findMany({ select: { id: true, code: true, name: true }, orderBy: { createdAt: "asc" } })
  const index = new Map<string, JobRow>()
  for (const j of jobs) for (const k of keysOf(j)) if (!index.has(k)) index.set(k, j)
  return index
}

/** The job a typed label means, added to Jobs & Sites when it's new (receipts use this as they're saved). */
export async function jobForLabel(label: string) {
  return jobFor(label, await jobIndex())
}

/**
 * Typed-in jobs and sites that aren't on the list yet get added to it, and the entries are linked to them.
 * Runs when a timesheet is sent (or edited by an admin), so half-typed drafts don't fill the list.
 * With no sheet id, it does every sent timesheet (once at start-up, for timesheets from before this).
 */
export async function linkSites(sheetId?: string) {
  const entries = await db.entry.findMany({
    where: { jobId: null, jobLabel: { not: "" }, day: sheetId ? { timesheetId: sheetId } : { timesheet: { status: "SENT" } } },
    select: { id: true, jobLabel: true },
  })
  if (!entries.length) return 0
  const index = await jobIndex()
  for (const e of entries) {
    const job = await jobFor(e.jobLabel, index)
    await db.entry.update({ where: { id: e.id }, data: { jobId: job.id, jobLabel: jobLabelOf(job) } })
  }
  return entries.length
}

/**
 * Renames a job or site. Unsent timesheets pick up the new name; sent ones keep the name they went out with.
 * If the new name is already on the list, the two are merged into that one.
 */
export async function renameJob(id: string, codeIn: string, nameIn: string) {
  const code = titleCase(codeIn).toUpperCase().slice(0, 40)
  const name = titleCase(nameIn).slice(0, 160)
  const label = jobLabelOf({ code, name })
  const other = (await db.job.findMany({ where: { id: { not: id } }, select: { id: true, code: true, name: true } })).find((j) => nameKey(jobLabelOf(j)) === nameKey(label))
  const target = other ?? (await db.job.update({ where: { id }, data: { code, name }, select: { id: true, code: true, name: true } }))
  await db.entry.updateMany({ where: { jobId: id }, data: { jobId: target.id } })
  await db.entry.updateMany({
    where: { jobId: target.id, day: { timesheet: { status: { in: ["DRAFT", "SENT_BACK"] } } } },
    data: { jobLabel: jobLabelOf(target) },
  })
  if (other) await db.job.delete({ where: { id } })
  return { merged: !!other, label: jobLabelOf(target) }
}

/** Start-up tidy: people's names, jobs and sites in capitals, and typed sites from sent timesheets added to the list. */
export async function tidyNames() {
  for (const u of await db.user.findMany({ select: { id: true, name: true } })) {
    const name = titleCase(u.name)
    if (name !== u.name) await db.user.update({ where: { id: u.id }, data: { name } })
  }
  for (const j of await db.job.findMany({ select: { id: true, code: true, name: true } })) {
    const code = titleCase(j.code).toUpperCase()
    const name = titleCase(j.name)
    if (code !== j.code || name !== j.name) await db.job.update({ where: { id: j.id }, data: { code, name } })
  }
  for (const e of await db.entry.findMany({ where: { jobLabel: { not: "" } }, select: { id: true, jobLabel: true } })) {
    const label = titleCase(e.jobLabel)
    if (label !== e.jobLabel) await db.entry.update({ where: { id: e.id }, data: { jobLabel: label } })
  }
  await linkSites()
}

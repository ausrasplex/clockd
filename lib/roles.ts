// Roles: Admin (everything), Worker (their own things only), and custom roles admins make on Roles. A custom role
// is a worker who can also see or manage some admin areas: Finance for payroll and claims, HR for leave, Owners for
// workwear …
//
// Each area has levels, lowest first; a higher level includes the ones below it. A role's permissions are stored as
// { area: level } (CustomRole.perms), e.g. { timesheets: "view", claims: "manage" }. Areas left out are off.
//
// No "server-only": the nav and the Roles editor use these too.

export type Level = { key: string; label: string; hint: string }
export type Area = { key: AreaKey; label: string; hint: string; levels: Level[] }

export type AreaKey = "timesheets" | "leave" | "claims" | "workwear" | "people" | "jobs" | "settings" | "layouts" | "emails"

export const AREAS: Area[] = [
  {
    key: "timesheets",
    label: "Timesheets",
    hint: "All Timesheets, PDFs and the CSV export",
    levels: [
      { key: "view", label: "View", hint: "See everyone's timesheets, download PDFs and the CSV" },
      { key: "manage", label: "Manage", hint: "Also edit, send back and email payroll again" },
    ],
  },
  {
    key: "leave",
    label: "Leave",
    hint: "All Leave",
    levels: [
      { key: "view", label: "View", hint: "See everyone's leave and who's away" },
      { key: "manage", label: "Approve", hint: "Also approve, decline and cancel. Emailed new requests (unless Settings › Leave names someone)" },
    ],
  },
  {
    key: "claims",
    label: "Receipts & Claims",
    hint: "All Claims (when receipts are on)",
    levels: [
      { key: "view", label: "View", hint: "See everyone's claims and receipts, and export the CSV" },
      { key: "manage", label: "Manage", hint: "Also fix receipts, send back, mark paid and share links" },
    ],
  },
  {
    key: "workwear",
    label: "Workwear",
    hint: "All Workwear and the item list",
    levels: [
      { key: "view", label: "View", hint: "See everyone's sizes and requests" },
      { key: "manage", label: "Approve", hint: "Also order, hand over or decline requests. Emailed new requests" },
      { key: "items", label: "+ Items", hint: "Also add and change the items people can ask for" },
    ],
  },
  {
    key: "people",
    label: "People",
    hint: "People and invites",
    levels: [
      { key: "view", label: "View", hint: "See everyone and waiting invites" },
      { key: "manage", label: "Manage", hint: "Also invite, switch off, reset passwords and set roles (never Admin, nor more than their own)" },
    ],
  },
  { key: "jobs", label: "Jobs & Sites", hint: "The job and site list", levels: [{ key: "manage", label: "Manage", hint: "Add, rename, merge, hide and delete jobs and sites" }] },
  { key: "settings", label: "Settings", hint: "Everything in Settings", levels: [{ key: "manage", label: "Manage", hint: "Timesheet rules, leave types, holidays, receipts, the mail server and backups" }] },
  { key: "layouts", label: "PDF Layouts", hint: "Timesheet PDF layouts", levels: [{ key: "manage", label: "Manage", hint: "Pick, import, copy and delete layouts" }] },
  { key: "emails", label: "Email Templates", hint: "How emails read and look", levels: [{ key: "manage", label: "Manage", hint: "Edit every email's wording and branding" }] },
]

export type Perms = Partial<Record<AreaKey, string>>

const area = (k: AreaKey) => AREAS.find((a) => a.key === k)!

/** How far into an area: 0 = off, 1 = its first level … */
export function rank(perms: Perms, k: AreaKey): number {
  const v = perms[k]
  return v ? area(k).levels.findIndex((l) => l.key === v) + 1 : 0
}

/** Whether these permissions reach `lvl` in an area (any level when left out). */
export function allows(perms: Perms, k: AreaKey, lvl?: string): boolean {
  const have = rank(perms, k)
  if (!lvl) return have > 0
  const need = area(k).levels.findIndex((l) => l.key === lvl) + 1
  return need > 0 && have >= need
}

/** Everything, at the top level: what an admin has. */
export const ALL_PERMS: Perms = Object.fromEntries(AREAS.map((a) => [a.key, a.levels[a.levels.length - 1].key]))

/** Stored or posted permissions, keeping only real areas and levels. */
export function cleanPerms(raw: unknown): Perms {
  const out: Perms = {}
  if (!raw || typeof raw !== "object") return out
  for (const a of AREAS) {
    const v = (raw as Record<string, unknown>)[a.key]
    if (typeof v === "string" && a.levels.some((l) => l.key === v)) out[a.key] = v
  }
  return out
}

/** True when every area in `a` is at or below its level in `b` (so whoever has `b` can hand `a` out). */
export const within = (a: Perms, b: Perms) => AREAS.every((x) => rank(a, x.key) <= rank(b, x.key))

/** Any admin area at all: they get the admin side of the nav. */
export const anyAdminArea = (perms: Perms) => AREAS.some((a) => rank(perms, a.key) > 0)

/** "Timesheets (view), Leave (approve)": a role's permissions in a line. */
export function permsLine(perms: Perms): string {
  const parts = AREAS.filter((a) => rank(perms, a.key)).map((a) => {
    const l = a.levels[rank(perms, a.key) - 1]
    return a.levels.length > 1 ? `${a.label} (${l.label.replace(/^\+ /, "+").toLowerCase()})` : a.label
  })
  return parts.length ? parts.join(", ") : "Nothing beyond a worker"
}

/** Ready-made starting points on New Role. All editable. */
export const PRESETS: { name: string; description: string; perms: Perms }[] = [
  { name: "Finance", description: "Payroll and expense claims", perms: { timesheets: "manage", claims: "manage" } },
  { name: "HR", description: "Leave requests and the people list", perms: { leave: "manage", people: "view" } },
  { name: "Owners", description: "Workwear requests and the item list", perms: { workwear: "items" } },
]

export const ROLE_NAME_MAX = 40

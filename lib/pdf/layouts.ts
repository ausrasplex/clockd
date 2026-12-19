import "server-only"
import { db } from "@/lib/db"
import { getSettings } from "@/lib/settings"
import type { Prisma } from "@/generated/prisma/client"
import { BUILT_INS, BUILT_IN_ORDER } from "./builtins"
import { checkLayout, type LayoutSpec } from "./spec"

// The layouts kept in the database: the built-ins (added on first use) plus any imported or copied.

/**
 * Adds the built-in layouts the first time (and picks Soft), so there's always something to draw with. Built-in
 * ones already stored are brought up to this version's (once per start): they can't be edited, so a stored one is
 * only ever an older copy, and this is how they get new parts like Leave and Totals. Copies and imports are left alone.
 */
export async function ensureLayouts() {
  if ((await db.pdfLayout.count()) === 0) return restoreBuiltIns()
  synced ??= syncBuiltIns().catch((e) => {
    synced = null
    console.warn("Built-in layouts not updated:", e instanceof Error ? e.message : e)
  })
  await synced
}
let synced: Promise<void> | null = null

async function syncBuiltIns() {
  for (const row of await db.pdfLayout.findMany({ where: { builtIn: { not: null } } })) {
    const r = row.builtIn ? checkLayout(BUILT_INS[row.builtIn]) : null
    if (!r?.ok || JSON.stringify(r.spec) === JSON.stringify(row.spec)) continue
    await db.pdfLayout.update({ where: { id: row.id }, data: { spec: r.spec as Prisma.InputJsonValue, description: r.spec.description } })
  }
}

/** Adds back any built-in layout that isn't there (deleted, or new in this version). */
export async function restoreBuiltIns() {
  const have = new Set((await db.pdfLayout.findMany({ select: { builtIn: true } })).map((l) => l.builtIn))
  for (const key of BUILT_IN_ORDER) {
    if (have.has(key)) continue
    const spec = checkLayout(BUILT_INS[key])
    if (!spec.ok) throw new Error(`Built-in layout ${key} is broken: ${spec.problems.join("; ")}`)
    await db.pdfLayout.create({ data: { name: spec.spec.name, description: spec.spec.description, spec: spec.spec as Prisma.InputJsonValue, builtIn: key } })
  }
  const s = await getSettings()
  if (!s.pdfLayoutId || !(await db.pdfLayout.findUnique({ where: { id: s.pdfLayoutId } }))) {
    const soft = await db.pdfLayout.findFirst({ where: { builtIn: "soft" } })
    if (soft) await db.settings.update({ where: { id: 1 }, data: { pdfLayoutId: soft.id } })
  }
}

export async function listLayouts() {
  await ensureLayouts()
  const all = await db.pdfLayout.findMany({ orderBy: { createdAt: "asc" } })
  // built-ins in their usual order, then the rest by when they were added
  return all.sort((a, b) => (a.builtIn ? BUILT_IN_ORDER.indexOf(a.builtIn) : 99) - (b.builtIn ? BUILT_IN_ORDER.indexOf(b.builtIn) : 99))
}

/** A stored layout's spec, checked. A stored one that no longer checks out falls back to Soft. */
export function specOf(row: { spec: unknown }): LayoutSpec {
  const r = checkLayout(row.spec)
  if (r.ok) return r.spec
  const soft = checkLayout(BUILT_INS.soft)
  if (!soft.ok) throw new Error("The Soft layout is broken")
  return soft.spec
}

/** The layout to draw with: the one asked for, else the one picked in Settings. */
export async function layoutFor(id?: string | null) {
  await ensureLayouts()
  const s = await getSettings()
  const row =
    (id ? await db.pdfLayout.findUnique({ where: { id } }) : null) ??
    (s.pdfLayoutId ? await db.pdfLayout.findUnique({ where: { id: s.pdfLayoutId } }) : null) ??
    (await db.pdfLayout.findFirst({ orderBy: { createdAt: "asc" } }))
  if (!row) throw new Error("No PDF layouts")
  return { row, spec: specOf(row) }
}

/** The JSON file for a layout (what Export downloads and Import reads). */
export function exportJson(spec: LayoutSpec) {
  return JSON.stringify(spec, null, 2) + "\n"
}

/** A name that isn't taken: "Classic form", "Classic form (2)" … */
export async function freeName(name: string) {
  const taken = new Set((await db.pdfLayout.findMany({ select: { name: true } })).map((l) => l.name))
  if (!taken.has(name)) return name
  for (let i = 2; ; i++) if (!taken.has(`${name} (${i})`)) return `${name} (${i})`
}

export const builtInSpec = (key: string) => {
  const r = checkLayout(BUILT_INS[key])
  return r.ok ? r.spec : null
}

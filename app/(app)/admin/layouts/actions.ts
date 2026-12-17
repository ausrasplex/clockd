"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { requirePerm } from "@/lib/dal"
import { freeName, restoreBuiltIns, specOf } from "@/lib/pdf/layouts"
import { checkLayout } from "@/lib/pdf/spec"
import type { Prisma } from "@/generated/prisma/client"
import type { AdminState } from "../actions"

const done = () => revalidatePath("/admin/layouts")

export async function pickLayout(id: string): Promise<AdminState> {
  await requirePerm("layouts")
  const row = await db.pdfLayout.findUnique({ where: { id } })
  if (!row) return { error: "That layout doesn't exist." }
  await db.settings.update({ where: { id: 1 }, data: { pdfLayoutId: id } })
  done()
  return { ok: `Timesheets now use ${row.name}.` }
}

/** A copy of a layout, to change (export it, edit the JSON, import it). */
export async function copyLayout(id: string): Promise<AdminState> {
  await requirePerm("layouts")
  const row = await db.pdfLayout.findUnique({ where: { id } })
  if (!row) return { error: "That layout doesn't exist." }
  const spec = specOf(row)
  const name = await freeName(`${row.name} copy`.slice(0, 60))
  await db.pdfLayout.create({ data: { name, description: row.description, spec: { ...spec, name } as Prisma.InputJsonValue } })
  done()
  return { ok: `Made ${name}.` }
}

export async function deleteLayout(id: string): Promise<AdminState> {
  await requirePerm("layouts")
  const row = await db.pdfLayout.findUnique({ where: { id } })
  if (!row) return { error: "That layout is already gone." }
  if ((await db.pdfLayout.count()) <= 1) return { error: "Keep at least one layout: it's what timesheets are drawn with." }
  await db.pdfLayout.delete({ where: { id } })
  // the one in use was deleted: use the first one left
  const s = await db.settings.findUnique({ where: { id: 1 }, select: { pdfLayoutId: true } })
  let note = ""
  if (s?.pdfLayoutId === id) {
    const next = await db.pdfLayout.findFirst({ orderBy: { createdAt: "asc" } })
    await db.settings.update({ where: { id: 1 }, data: { pdfLayoutId: next?.id ?? null } })
    note = next ? ` Timesheets now use ${next.name}.` : ""
  }
  done()
  return { ok: `Deleted ${row.name}.${note}` }
}

export async function restoreLayouts(): Promise<AdminState> {
  await requirePerm("layouts")
  const before = await db.pdfLayout.count()
  await restoreBuiltIns()
  const added = (await db.pdfLayout.count()) - before
  done()
  return { ok: added ? `Restored ${added} built-in ${added === 1 ? "layout" : "layouts"}.` : "All the built-in layouts are already here." }
}

/** Imports one layout, or a list (as Export All makes), from a .json file or pasted JSON. */
export async function importLayouts(_: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("layouts")
  const file = f.get("file")
  let text = String(f.get("json") ?? "").trim()
  if (file instanceof File && file.size) {
    if (file.size > 512_000) return { error: "That file is too big for a layout (over 500 KB)." }
    text = await file.text()
  }
  if (!text) return { error: "Choose a .json file, or paste the layout's JSON." }
  // an AI may wrap it in a code fence
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "")
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    return { error: `That isn't valid JSON: ${e instanceof Error ? e.message : "it couldn't be read"}.` }
  }
  const list = Array.isArray(data) ? data : [data]
  if (!list.length || list.length > 30) return { error: "Import between 1 and 30 layouts at a time." }

  const checked = list.map((x, i) => ({ i, r: checkLayout(x) }))
  const bad = checked.filter((c) => !c.r.ok)
  if (bad.length) {
    const lines = bad.flatMap((c) => (c.r.ok ? [] : c.r.problems.map((p) => (list.length > 1 ? `Layout ${c.i + 1}: ${p}` : p))))
    return { error: `Nothing was imported. ${lines.slice(0, 8).join(" · ")}` }
  }
  const names: string[] = []
  for (const c of checked) {
    if (!c.r.ok) continue
    const name = await freeName(c.r.spec.name)
    await db.pdfLayout.create({ data: { name, description: c.r.spec.description, spec: { ...c.r.spec, name } as Prisma.InputJsonValue } })
    names.push(name)
  }
  done()
  return { ok: `Imported ${names.join(", ")}. Press Preview to try ${names.length === 1 ? "it" : "them"}.` }
}

const PNG = [0x89, 0x50, 0x4e, 0x47]
const JPG = [0xff, 0xd8, 0xff]

/** The company details layouts can show, and the options every layout follows. */
export async function saveCompany(_: AdminState, f: FormData): Promise<AdminState> {
  await requirePerm("layouts")
  const companyName = String(f.get("companyName") ?? "").trim().slice(0, 80)
  const brandColor = String(f.get("brandColor") ?? "").trim()
  if (!/^#[0-9a-fA-F]{6}$/.test(brandColor)) return { error: "Pick a colour." }
  const data: Prisma.SettingsUpdateInput = {
    companyName,
    brandColor,
    pdfSignatures: f.get("pdfSignatures") === "on",
    pdfJobsPage: f.get("pdfJobsPage") === "on",
    pdfNotes: f.get("pdfNotes") === "on",
  }
  const logo = f.get("logo")
  if (f.get("removeLogo") === "on") {
    data.companyLogo = null
    data.logoType = null
  } else if (logo instanceof File && logo.size) {
    if (logo.size > 500_000) return { error: "The logo should be under 500 KB." }
    const bytes = new Uint8Array(await logo.arrayBuffer())
    const is = (sig: number[]) => sig.every((b, i) => bytes[i] === b)
    const type = is(PNG) ? "image/png" : is(JPG) ? "image/jpeg" : null
    if (!type) return { error: "The logo needs to be a PNG or JPEG (PDFs can't use SVG)." }
    data.companyLogo = bytes
    data.logoType = type
  }
  await db.settings.update({ where: { id: 1 }, data })
  done()
  return { ok: "Saved." }
}

import { PassThrough, Readable } from "node:stream"
import { ZipArchive } from "archiver"
import { claimByLink, downloadName } from "@/lib/claims"
import { receiptPath } from "@/lib/receipts/files"
import { loadClaim } from "@/lib/claim-data"
import { claimBase, claimCsv } from "@/lib/claim-send"
import { claimPdf } from "@/lib/claim-pdf"
import { getSettings } from "@/lib/settings"

/** Download All: the receipts, summary PDF and CSV as one ZIP, built as it downloads (nothing big kept on disk). */
export async function GET(_: Request, ctx: RouteContext<"/c/[token]/zip">) {
  const { token } = await ctx.params
  const link = await claimByLink(token)
  if (!link) return new Response("This link has expired.", { status: 404 })
  const c = (await loadClaim(link.id))!
  const base = claimBase(c)
  const zip = new ZipArchive({ zlib: { level: 1 } }) // photos and PDFs are already compressed
  const out = new PassThrough()
  zip.on("error", (e: Error) => out.destroy(e))
  zip.pipe(out)
  zip.append(await claimPdf(c, (await getSettings()).companyName.trim()), { name: `${base}/${base}.pdf` })
  zip.append(claimCsv(c), { name: `${base}/${base}.csv` })
  c.receipts.forEach((r, i) => zip.file(receiptPath(r.file), { name: `${base}/${downloadName(i + 1, r.store, r.mime === "application/pdf" ? "pdf" : "jpg")}` }))
  void zip.finalize()
  return new Response(Readable.toWeb(out) as ReadableStream, {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${base}.zip"`, "cache-control": "private, no-store", "x-robots-tag": "noindex" },
  })
}

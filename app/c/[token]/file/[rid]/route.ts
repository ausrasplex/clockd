import { claimByLink, downloadName } from "@/lib/claims"
import { readReceiptFile, thumbOf } from "@/lib/receipts/files"
import { loadClaim } from "@/lib/claim-data"
import { claimBase, claimCsv } from "@/lib/claim-send"
import { claimPdf } from "@/lib/claim-pdf"
import { getSettings } from "@/lib/settings"

const NO_STORE = { "cache-control": "private, no-store", "x-robots-tag": "noindex" }

/** One file from a claim's private link: a receipt (by id), or summary.pdf / summary.csv. */
export async function GET(req: Request, ctx: RouteContext<"/c/[token]/file/[rid]">) {
  const { token, rid } = await ctx.params
  const link = await claimByLink(token)
  if (!link) return new Response("This link has expired.", { status: 404 })
  if (rid === "summary.pdf" || rid === "summary.csv") {
    const c = (await loadClaim(link.id))!
    const pdf = rid.endsWith("pdf")
    const body = pdf ? new Uint8Array(await claimPdf(c, (await getSettings()).companyName.trim())) : claimCsv(c)
    return new Response(body, { headers: { ...NO_STORE, "content-type": pdf ? "application/pdf" : "text/csv; charset=utf-8", "content-disposition": `${pdf ? "inline" : "attachment"}; filename="${claimBase(c)}.${pdf ? "pdf" : "csv"}"` } })
  }
  const i = link.receipts.findIndex((r) => r.id === rid)
  if (i < 0) return new Response("Not found", { status: 404 })
  const r = link.receipts[i]
  const url = new URL(req.url)
  if (url.searchParams.has("thumb") && r.mime.startsWith("image/")) {
    return new Response(new Uint8Array(await thumbOf(r.file, 480)), { headers: { ...NO_STORE, "content-type": "image/jpeg" } })
  }
  const name = downloadName(i + 1, r.store, r.mime === "application/pdf" ? "pdf" : "jpg")
  return new Response(new Uint8Array(await readReceiptFile(r.file)), {
    headers: { ...NO_STORE, "content-type": r.mime, "content-disposition": `${url.searchParams.has("download") ? "attachment" : "inline"}; filename="${name}"` },
  })
}

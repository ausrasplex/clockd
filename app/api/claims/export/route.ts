import { apiCan } from "@/lib/admin-api"
import { db } from "@/lib/db"
import { claimCsv } from "@/lib/claim-send"
import type { FullClaim } from "@/lib/claim-data"
import { readQuery } from "@/lib/search-query"
import { claimMatches, claimSearchWhere } from "@/lib/claim-search"
import { today } from "@/lib/hours"

const STATUS = { open: ["SENT"], back: ["SENT_BACK"], paid: ["PAID"], all: ["SENT", "SENT_BACK", "PAID"] } as const

/** Every receipt in the claims All Claims is showing, as one CSV. */
export async function GET(req: Request) {
  if (!(await apiCan("claims"))) return new Response("Not allowed", { status: 403 })
  const sp = new URL(req.url).searchParams
  const s = (sp.get("s") ?? "all") as keyof typeof STATUS
  const who = sp.get("who") || undefined
  const paid = sp.get("paid") ?? ""
  // the search on All Claims too, so the CSV is what's on screen
  const q = (sp.get("q") ?? "").trim().slice(0, 120)
  const query = readQuery(q, today())
  const found = (await db.claim.findMany({
    where: { AND: [{ status: { in: [...(STATUS[s] ?? STATUS.all)] }, ...(who ? { userId: who } : {}) }, claimSearchWhere(query)] },
    orderBy: { sentAt: "asc" },
    include: { user: { select: { id: true, name: true, email: true } }, receipts: { orderBy: [{ date: "asc" }, { createdAt: "asc" }], include: { card: { select: { name: true, last4: true } } } } },
  })) as FullClaim[]
  const claims = q ? found.filter((c) => claimMatches(c, query)) : found
  const keep = (r: FullClaim["receipts"][number]) => (paid.startsWith("card:") ? r.cardId === paid.slice(5) : paid ? r.paidWith === paid : true)
  const csvs = claims.map((c) => claimCsv({ ...c, receipts: c.receipts.filter(keep) }).trimEnd().split("\r\n"))
  const head = csvs[0]?.[0] ?? claimCsv({ receipts: [], user: { name: "" } } as unknown as FullClaim).trimEnd()
  return new Response([head, ...csvs.flatMap((rows) => rows.slice(1))].join("\r\n") + "\r\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="clockd-claims.csv"' },
  })
}

import Link from "next/link"
import { FileText } from "lucide-react"
import { dayShort, fromDb } from "@/lib/hours"
import { showMoney } from "@/lib/money"

type Row = { id: string; store: string; date: Date; category: string; jobLabel: string; paidWith: string; totalCents: number; mime: string; card: { name: string; last4: string } | null }

const TONE: Record<string, string> = { CASH: "bg-bg", PERSONAL_CARD: "bg-a1 text-on-a", BUSINESS_CARD: "bg-a2 text-on-a" }

/** One receipt in a list: a thumbnail, where and when, how it was paid, and the amount. */
export function ReceiptRow({ r, href }: { r: Row; href?: string }) {
  const paid = r.paidWith === "CASH" ? "Cash" : r.paidWith === "PERSONAL_CARD" ? "Personal Card" : r.card ? `Business · ${r.card.last4}` : "Business Card"
  const body = (
    <>
      <span className="flex h-14 w-11 flex-none items-center justify-center overflow-hidden rounded-lg border border-line bg-surface2">
        {r.mime.startsWith("image/") ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small picture from our own API
          <img src={`/api/receipts/${r.id}/file?thumb=1`} alt="" className="size-full object-cover object-top" loading="lazy" />
        ) : (
          <FileText className="size-5 text-muted-foreground" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-bold">{r.store}</span>
        <span className="truncate text-xs text-muted-foreground">{[dayShort(fromDb(r.date)), r.category, r.jobLabel || "No job"].filter(Boolean).join(" · ")}</span>
        <span className={`self-start rounded-full px-2 py-0.5 text-[11px] font-bold ${TONE[r.paidWith]}`}>{paid}</span>
      </span>
      <span className="text-[15px] font-extrabold tabular-nums">{showMoney(r.totalCents)}</span>
    </>
  )
  // the file itself (for people who can see claims but not change them): opens in a new tab
  if (href?.startsWith("/api/"))
    return (
      <a href={href} target="_blank" rel="noopener" className="lift flex items-center gap-3 py-3">
        {body}
      </a>
    )
  return href ? (
    <Link href={href} className="lift flex items-center gap-3 py-3">
      {body}
    </Link>
  ) : (
    <div className="flex items-center gap-3 py-3">{body}</div>
  )
}

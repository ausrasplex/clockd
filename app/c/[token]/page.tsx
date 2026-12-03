import { Download, FileText, Lock } from "lucide-react"
import { Mark } from "@/components/brand/logo"
import { claimByLink, claimRef, downloadName } from "@/lib/claims"
import { getSettings } from "@/lib/settings"
import { dayShort, fromDb } from "@/lib/hours"
import { showMoney } from "@/lib/money"
import { paidLabel } from "@/lib/claim-data"

export const metadata = { title: "Expense claim · Clock'd", robots: { index: false, follow: false } }

const mb = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const day = (d: Date) => d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: process.env.TZ || "Australia/Melbourne" })

/** A claim's private page, for accounts: every receipt, Download All, the summary PDF and CSV. No sign-in; the link is the key. */
export default async function ClaimLinkPage({ params }: PageProps<"/c/[token]">) {
  const { token } = await params
  const c = await claimByLink(token)
  if (!c) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg p-6 text-ink">
        <div className="flex max-w-sm flex-col items-center gap-3 rounded-3xl bg-surface p-8 text-center">
          <Mark size={44} />
          <h1 className="text-xl font-extrabold">This link has expired</h1>
          <p className="text-sm text-muted-foreground">Ask whoever sent it for a new one. Admins can make a new link from the claim in Clock&apos;d.</p>
        </div>
      </main>
    )
  }
  const s = await getSettings()
  const total = c.receipts.reduce((a, r) => a + r.size, 0)
  return (
    <main className="min-h-screen bg-bg px-4 pt-7 pb-10 text-ink">
      <div className="mx-auto flex max-w-[1120px] flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Mark size={36} />
          <span className="text-lg font-extrabold">Clock&apos;d</span>
          <span className="ml-auto flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
            <Lock className="size-3.5" />
            Private link · works until {day(c.linkExpires!)}
          </span>
        </div>
        <section className="flex flex-wrap items-end gap-5 rounded-[28px] bg-hero p-6 text-hero-ink">
          <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1.5">
            <p className="text-xs font-bold tracking-[0.08em] text-a1 uppercase">
              Expense claim {claimRef(c.id)}
              {s.companyName ? ` · ${s.companyName}` : ""}
            </p>
            <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.02em]">
              {c.user.name} · {c.receipts.length} receipt{c.receipts.length === 1 ? "" : "s"}
            </h1>
            <p className="text-sm text-hero-muted">
              {c.sentAt ? `Sent ${day(c.sentAt)} · ` : ""}
              {showMoney(c.owedCents)} to reimburse · {showMoney(c.cardCents)} on business cards · GST {showMoney(c.gstCents)}
            </p>
          </div>
          <div className="flex flex-[0_1_260px] flex-col gap-2">
            <a href={`/c/${token}/zip`} className="flex h-13 items-center justify-center gap-2.5 rounded-full bg-a3 text-base font-extrabold text-on-a">
              <Download className="size-5" />
              Download All (ZIP)
            </a>
            <span className="text-center text-xs text-hero-muted">
              {mb(total)} · {c.receipts.length} receipt{c.receipts.length === 1 ? "" : "s"}, the summary PDF and CSV
            </span>
          </div>
        </section>
        <div className="flex flex-wrap gap-2">
          <a href={`/c/${token}/file/summary.pdf`} className="flex h-10 items-center rounded-full border border-outline bg-surface px-4 text-[13px] font-bold">
            Summary PDF
          </a>
          <a href={`/c/${token}/file/summary.csv`} className="flex h-10 items-center rounded-full border border-outline bg-surface px-4 text-[13px] font-bold">
            CSV
          </a>
        </div>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
          {c.receipts.map((r, i) => {
            const img = r.mime.startsWith("image/")
            const name = downloadName(i + 1, r.store, img ? "jpg" : "pdf")
            return (
              <li key={r.id} className="flex flex-col gap-3 rounded-3xl bg-surface p-3.5">
                <a href={`/c/${token}/file/${r.id}`} target="_blank" rel="noopener" className="flex h-64 items-center justify-center overflow-hidden rounded-2xl bg-surface2">
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element -- the receipt, from this server
                    <img src={`/c/${token}/file/${r.id}?thumb=1`} alt={`Receipt from ${r.store}`} className="size-full object-contain" loading="lazy" />
                  ) : (
                    <span className="flex flex-col items-center gap-2 text-sm font-bold text-muted-foreground">
                      <FileText className="size-8" />
                      PDF
                    </span>
                  )}
                </a>
                <div className="flex items-start gap-2.5">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-extrabold">
                      {i + 1}. {r.store}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {dayShort(fromDb(r.date))} · {[r.category, paidLabel(r)].filter(Boolean).join(" · ")}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {name} · {mb(r.size)}
                    </span>
                  </span>
                  <span className="text-base font-extrabold tabular-nums">{showMoney(r.totalCents)}</span>
                </div>
                <a href={`/c/${token}/file/${r.id}?download=1`} className="flex h-10 items-center justify-center gap-2 rounded-full border border-outline text-[13px] font-bold">
                  <Download className="size-4" />
                  Download
                </a>
              </li>
            )
          })}
        </ul>
        <p className="text-xs leading-normal text-muted-foreground">Anyone with this link can see these receipts until it expires. An admin can cancel it or make a new one in Clock&apos;d.</p>
      </div>
    </main>
  )
}

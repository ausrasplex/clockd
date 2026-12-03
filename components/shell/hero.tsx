import Link from "next/link"
import { cn } from "cn"

/** The navy hero card with its three pastel tiles (lilac, peach, lime). */
export function Hero({ eyebrow, title, line, children, action }: { eyebrow?: React.ReactNode; title: React.ReactNode; line?: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-hero p-5 text-hero-ink desk:p-6">
      <div className="flex flex-col gap-1.5">
        {eyebrow ? <p className="text-xs font-bold tracking-[0.08em] text-a1 uppercase">{eyebrow}</p> : null}
        <p className="text-[22px] leading-[1.2] font-extrabold tracking-[-0.02em] desk:text-[26px]">{title}</p>
        {line ? <p className="text-[13px] text-hero-muted">{line}</p> : null}
      </div>
      {/* phones: tiles keep a readable width and scroll sideways when they don't all fit; desktop: three across */}
      {children ? (
        <div className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-2 overflow-x-auto px-5 [scrollbar-width:none] desk:mx-0 desk:grid desk:grid-cols-3 desk:gap-3 desk:overflow-visible desk:px-0 [&::-webkit-scrollbar]:hidden">
          {children}
        </div>
      ) : null}
      {action}
    </section>
  )
}

const TONE = { a1: "bg-a1", a2: "bg-a2", a3: "bg-a3" } as const

/** On phones a tile is as wide as its content and grows to fill the row; the row scrolls when they don't all fit. */
export function Tile({ tone, label, value, caption, href }: { tone: keyof typeof TONE; label: string; value: string; caption?: string; href?: string }) {
  const cls = cn("flex flex-[1_0_auto] snap-start flex-col gap-0.5 rounded-xl p-3 text-on-a desk:min-w-0 desk:p-4", TONE[tone], href && "lift")
  const body = (
    <>
      <span className="text-[11px] font-bold whitespace-nowrap desk:truncate desk:text-xs">{label}</span>
      <span className="text-[22px] font-extrabold tracking-[-0.02em] whitespace-nowrap tabular-nums desk:text-[28px]">{value}</span>
      {caption ? <span className="text-[11px] whitespace-nowrap text-on-a-muted desk:truncate desk:text-xs">{caption}</span> : null}
    </>
  )
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

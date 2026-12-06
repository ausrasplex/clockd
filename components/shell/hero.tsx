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
      {/* every tile is as wide as the widest one (1fr columns in a max-content grid), and the row
          stretches to fill the card when there's room; when there isn't, it scrolls sideways */}
      {children ? (
        <div className="-mx-5 snap-x snap-mandatory scroll-px-5 overflow-x-auto px-5 [scrollbar-width:none] desk:-mx-6 desk:scroll-px-6 desk:px-6 [&::-webkit-scrollbar]:hidden">
          <div className="grid w-max min-w-full grid-flow-col auto-cols-fr gap-2 desk:gap-3">{children}</div>
        </div>
      ) : null}
      {action}
    </section>
  )
}

const TONE = { a1: "bg-a1", a2: "bg-a2", a3: "bg-a3" } as const

/** Sized by the Hero row: all tiles match the widest. The extra right padding is the buffer past the longest text. */
export function Tile({ tone, label, value, caption, href }: { tone: keyof typeof TONE; label: string; value: string; caption?: string; href?: string }) {
  const cls = cn("flex snap-start flex-col gap-0.5 rounded-xl p-3 pr-6 text-on-a desk:p-4 desk:pr-8", TONE[tone], href && "lift")
  const body = (
    <>
      <span className="text-[11px] font-bold whitespace-nowrap desk:text-xs">{label}</span>
      <span className="text-[22px] font-extrabold tracking-[-0.02em] whitespace-nowrap tabular-nums desk:text-[28px]">{value}</span>
      {caption ? <span className="text-[11px] whitespace-nowrap text-on-a-muted desk:text-xs">{caption}</span> : null}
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

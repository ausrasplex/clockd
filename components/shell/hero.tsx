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
      {/* the tiles share the card's width evenly and never scroll; on narrow phones their figures shrink to fit */}
      {children ? <div className="grid grid-flow-col auto-cols-fr gap-2 desk:gap-3">{children}</div> : null}
      {action}
    </section>
  )
}

const TONE = { a1: "bg-a1", a2: "bg-a2", a3: "bg-a3" } as const

/**
 * A third of the Hero row. Nothing is cut off: the figure sizes itself to the tile (about seven characters, like
 * "$862.45", always fit; up to 22px, 28px on desktop) and labels and captions wrap onto a second line.
 */
export function Tile({ tone, label, value, caption, href }: { tone: keyof typeof TONE; label: string; value: string; caption?: string; href?: string }) {
  const cls = cn("@container flex min-w-0 flex-col gap-0.5 rounded-xl px-2.5 py-3 text-on-a desk:p-4 desk:pr-6", TONE[tone], href && "lift")
  const body = (
    <>
      <span className="text-[11px] leading-tight font-bold [overflow-wrap:anywhere] desk:text-xs">{label}</span>
      <span className="mt-auto text-[min(22px,23cqi)] leading-tight font-extrabold tracking-[-0.02em] whitespace-nowrap tabular-nums desk:text-[min(28px,23cqi)]">{value}</span>
      {caption ? <span className="text-[11px] leading-tight text-on-a-muted [overflow-wrap:anywhere] desk:text-xs">{caption}</span> : null}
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

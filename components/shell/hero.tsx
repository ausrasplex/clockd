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
      {children ? <div className="grid grid-cols-3 gap-2 desk:gap-3">{children}</div> : null}
      {action}
    </section>
  )
}

const TONE = { a1: "bg-a1", a2: "bg-a2", a3: "bg-a3" } as const

/** money: amounts like $1,284.60 are wider than hours, so they get a smaller size on phones. */
export function Tile({ tone, label, value, caption, href, money }: { tone: keyof typeof TONE; label: string; value: string; caption?: string; href?: string; money?: boolean }) {
  const cls = cn("flex min-w-0 flex-col gap-0.5 rounded-xl p-3 text-on-a desk:p-4", TONE[tone], href && "lift")
  const body = (
    <>
      <span className="truncate text-[11px] font-bold desk:text-xs">{label}</span>
      <span className={cn("font-extrabold tracking-[-0.02em] tabular-nums desk:text-[28px]", money ? "text-[clamp(13px,4.3vw,22px)]" : "text-[22px]")}>{value}</span>
      {caption ? <span className="truncate text-[11px] text-on-a-muted desk:text-xs">{caption}</span> : null}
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

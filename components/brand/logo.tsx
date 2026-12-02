import { cn } from "cn"

/** The Clock'd icon (brand/clockd-icon.svg): a clock in a lilac, peach and lime ring with a tick, on deep purple. */
export function Mark({ size = 32, className }: { size?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small local SVG; next/image adds nothing here
  return <img src="/brand/clockd-icon.svg" alt="" aria-hidden="true" width={size} height={size} className={cn("flex-none", className)} />
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-ink", className)}>
      <Mark size={36} />
      Clock&apos;d
    </span>
  )
}

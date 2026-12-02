import { cn } from "cn"

export function PageHeader({ title, subtitle, actions, back }: { title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; back?: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-1.5 pt-4 pb-5">
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        {back}
        <h1 className="min-w-0 flex-1 break-words">{title}</h1>
        {actions}
      </div>
      {subtitle ? <p className="text-sm font-medium text-muted-foreground">{subtitle}</p> : null}
    </div>
  )
}

export function PageBody({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto flex max-w-[1100px] flex-col gap-5", className)}>{children}</div>
}

/** A white page card with an optional title. */
export function Panel({ title, action, children, className }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("flex flex-col gap-3 rounded-3xl bg-surface p-5", className)}>
      {title || action ? (
        <div className="flex items-center justify-between gap-3">
          {title ? <h2 className="text-base font-extrabold">{title}</h2> : <span />}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  )
}

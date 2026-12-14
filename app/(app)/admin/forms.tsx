"use client"

import { useActionState, useTransition } from "react"
import { toast } from "sonner"
import { Loader2, MoreHorizontal } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { FormError, Notice } from "@/components/auth-card"
import { SubmitButton } from "@/components/submit-button"
import { Button } from "@/components/ui/button"
import type { AdminState } from "./actions"

type Action = (state: AdminState, f: FormData) => Promise<AdminState>

/** A form wired to an admin action, with its error or confirmation above the fields. */
export function ActionForm({ action, children, className }: { action: Action; children: React.ReactNode; className?: string }) {
  const [state, run] = useActionState(action, undefined)
  return (
    <form action={run} className={className ?? "flex flex-col gap-3"}>
      <FormError message={state?.error} />
      {state?.ok ? <Notice>{state.ok}</Notice> : null}
      {children}
    </form>
  )
}

/** A button that runs an action straight away and says how it went. */
export function ActionButton({
  run,
  children,
  confirm,
  ...props
}: { run: () => Promise<AdminState | void>; confirm?: string } & Omit<React.ComponentProps<typeof Button>, "onClick">) {
  const [pending, start] = useTransition()
  return (
    <Button
      {...props}
      disabled={pending || props.disabled}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return
        start(async () => {
          const res = await run()
          if (res?.error) toast.error(res.error)
          else if (res?.ok) toast.success(res.ok)
        })
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : null}
      {children}
    </Button>
  )
}

export { SubmitButton }

export type MenuAction = { label: string; run: () => Promise<AdminState | void>; confirm?: string; danger?: boolean; icon: React.ReactNode }

/**
 * A ⋯ button at the end of a row that opens its actions as a menu, to keep long lists compact. Styled as Docket's:
 * a ghost icon button, a w-56 menu with the standard item size, an icon on every item, and the red items below a divider.
 */
export function RowMenu({ label, items }: { label: string; items: MenuAction[] }) {
  const [pending, start] = useTransition()
  if (!items.length) return <span className="size-10 flex-none" />
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} disabled={pending} className="flex-none">
          {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {items.map((it, i) => (
          <div key={it.label}>
            {it.danger && i > 0 && !items[i - 1].danger ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem
              variant={it.danger ? "destructive" : "default"}
              onSelect={() => {
                if (it.confirm && !window.confirm(it.confirm)) return
                start(async () => {
                  const res = await it.run()
                  if (res?.error) toast.error(res.error)
                  else if (res?.ok) toast.success(res.ok)
                })
              }}
            >
              {it.icon}
              {it.label}
            </DropdownMenuItem>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

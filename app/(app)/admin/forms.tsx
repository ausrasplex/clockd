"use client"

import { useActionState, useTransition } from "react"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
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

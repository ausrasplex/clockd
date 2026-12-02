"use client"

import { useActionState } from "react"
import { FormError, Notice } from "@/components/auth-card"
import { SubmitButton } from "@/components/submit-button"
import { Input } from "@/components/ui/input"
import { changePassword, rename } from "./actions"

export function NameForm({ name }: { name: string }) {
  const [state, action] = useActionState(rename, undefined)
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormError message={state?.error} />
      {state?.ok ? <Notice>{state.ok}</Notice> : null}
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        Your name
        <span className="flex gap-2">
          <Input name="name" defaultValue={name} autoComplete="name" required />
          <SubmitButton variant="outline">Save</SubmitButton>
        </span>
      </label>
    </form>
  )
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, undefined)
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormError message={state?.error} />
      {state?.ok ? <Notice>{state.ok}</Notice> : null}
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        Current password
        <Input name="current" type="password" autoComplete="current-password" required />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        New password (10+ characters)
        <Input name="next" type="password" autoComplete="new-password" minLength={10} required />
      </label>
      <SubmitButton variant="outline">Change password</SubmitButton>
    </form>
  )
}

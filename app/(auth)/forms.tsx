"use client"

import { useActionState } from "react"
import { AuthField, FormError } from "@/components/auth-card"
import { SubmitButton } from "@/components/submit-button"
import { acceptInvite, resetPassword, signIn, signUpFirst } from "./actions"

export function SignInForm({ next }: { next: string }) {
  const [state, action] = useActionState(signIn, undefined)
  return (
    <form action={action} className="flex flex-col gap-[18px]">
      <FormError message={state?.error} />
      <input type="hidden" name="next" value={next} />
      <AuthField label="Email" name="email" type="email" autoComplete="username" required autoFocus />
      <AuthField label="Password" name="password" type="password" autoComplete="current-password" required />
      <SubmitButton>Sign in</SubmitButton>
    </form>
  )
}

export function SignUpForm() {
  const [state, action] = useActionState(signUpFirst, undefined)
  return (
    <form action={action} className="flex flex-col gap-[18px]">
      <FormError message={state?.error} />
      <AuthField label="Your name" name="name" autoComplete="name" required autoFocus />
      <AuthField label="Email" name="email" type="email" autoComplete="username" required />
      <AuthField label="Password (10+ characters)" name="password" type="password" autoComplete="new-password" minLength={10} required />
      <SubmitButton>Create account</SubmitButton>
    </form>
  )
}

export function InviteForm({ token, email, name }: { token: string; email: string; name: string }) {
  const [state, action] = useActionState(acceptInvite.bind(null, token), undefined)
  return (
    <form action={action} className="flex flex-col gap-[18px]">
      <FormError message={state?.error} />
      <AuthField label="Email" value={email} readOnly autoComplete="username" />
      <AuthField label="Your name" name="name" defaultValue={name} autoComplete="name" required autoFocus={!name} />
      <AuthField label="Choose a password (10+ characters)" name="password" type="password" autoComplete="new-password" minLength={10} required autoFocus={!!name} />
      <SubmitButton>Join Clock&apos;d</SubmitButton>
    </form>
  )
}

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPassword.bind(null, token), undefined)
  return (
    <form action={action} className="flex flex-col gap-[18px]">
      <FormError message={state?.error} />
      <AuthField label="New password (10+ characters)" name="password" type="password" autoComplete="new-password" minLength={10} required autoFocus />
      <AuthField label="Type it again" name="confirm" type="password" autoComplete="new-password" required />
      <SubmitButton>Set password</SubmitButton>
    </form>
  )
}

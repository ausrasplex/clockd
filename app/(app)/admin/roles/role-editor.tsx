"use client"

import { useActionState, useCallback, useEffect, useState, useTransition } from "react"
import { toast } from "sonner"
import { Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { FormError } from "@/components/auth-card"
import { AREAS, PRESETS, ROLE_NAME_MAX, rank, type Perms } from "@/lib/roles"
import type { AdminState } from "../actions"
import { SubmitButton } from "../forms"

type Save = (s: AdminState, f: FormData) => Promise<AdminState>
export type RoleRow = { id: string; name: string; description: string; perms: Perms }

/** New Role: a button that opens an empty editor, with ready-made starting points. */
export function NewRole({ save }: { save: Save }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus />
        New Role
      </Button>
      <RoleDialog open={open} onOpenChange={setOpen} save={save} />
    </>
  )
}

/** The ⋯ at the end of a role's row: Edit (opens the editor) and Delete. */
export function RoleMenu({ role, people, save, remove }: { role: RoleRow; people: number; save: Save; remove: () => Promise<AdminState> }) {
  const [editing, setEditing] = useState(false)
  const [pending, start] = useTransition()
  const confirm = people
    ? `Delete ${role.name}? ${people === 1 ? "The 1 person with it becomes a worker" : `The ${people} people with it become workers`}.`
    : `Delete ${role.name}?`
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Options for ${role.name}`} disabled={pending} className="flex-none">
            {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil />
            Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              if (!window.confirm(confirm)) return
              start(async () => {
                const r = await remove()
                if (r?.error) toast.error(r.error)
                else if (r?.ok) toast.success(r.ok)
              })
            }}
          >
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <RoleDialog open={editing} onOpenChange={setEditing} save={save} role={role} />
    </>
  )
}

function RoleDialog({ open, onOpenChange, save, role }: { open: boolean; onOpenChange: (o: boolean) => void; save: Save; role?: RoleRow }) {
  const close = useCallback(() => onOpenChange(false), [onOpenChange])
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-3xl sm:max-w-xl">
        <DialogTitle className="text-lg font-extrabold">{role ? `Edit ${role.name}` : "New Role"}</DialogTitle>
        <DialogDescription>
          People with this role still fill in and send their own timesheets, like a worker. Choose which admin areas they can also see or manage.
        </DialogDescription>
        {/* a fresh form each time it opens, so a cancelled edit doesn't linger */}
        {open ? <RoleForm save={save} role={role} done={close} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function RoleForm({ save, role, done }: { save: Save; role?: RoleRow; done: () => void }) {
  const [state, run] = useActionState(save, undefined)
  const [name, setName] = useState(role?.name ?? "")
  const [description, setDescription] = useState(role?.description ?? "")
  const [perms, setPerms] = useState<Perms>(role?.perms ?? {})

  // saved: say so and close
  useEffect(() => {
    if (state?.ok) {
      toast.success(state.ok)
      done()
    }
  }, [state, done])

  const count = AREAS.filter((a) => rank(perms, a.key)).length
  return (
    <form action={run} className="flex flex-col gap-3">
      <FormError message={state?.error} />
      {!role ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-bold text-muted-foreground">Start from</span>
          {PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => {
                setName(p.name)
                setDescription(p.description)
                setPerms(p.perms)
              }}
              className="min-h-9 cursor-pointer rounded-full border border-outline bg-surface px-3.5 text-[13px] font-bold hover:bg-surface2"
            >
              {p.name}
            </button>
          ))}
        </div>
      ) : null}
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        Name
        <Input name="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={ROLE_NAME_MAX} placeholder="e.g. Finance" required />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        What it&apos;s for (optional)
        <Input name="description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={160} placeholder="e.g. Payroll and expense claims" />
      </label>

      <div className="flex flex-col">
        <div className="flex items-baseline justify-between gap-3 pt-2 pb-1">
          <h3 className="text-[15px] font-extrabold">What they can do</h3>
          <span className="text-xs font-semibold text-muted-foreground">{count ? `${count} of ${AREAS.length} areas` : "Nothing yet"}</span>
        </div>
        {AREAS.map((a) => {
          const r = rank(perms, a.key)
          const level = r ? a.levels[r - 1] : null
          return (
            <div key={a.key} className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0 sm:flex-row sm:items-center sm:gap-4">
              <input type="hidden" name={`perm_${a.key}`} value={level?.key ?? ""} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-bold">{a.label}</span>
                <span className="text-xs leading-snug text-muted-foreground">{level ? level.hint : `Off · ${a.hint}`}</span>
              </span>
              <span role="radiogroup" aria-label={a.label} className="flex flex-none gap-1 self-start rounded-full bg-surface2 p-1 sm:self-auto">
                {[null, ...a.levels].map((l) => {
                  const on = (l?.key ?? null) === (level?.key ?? null)
                  return (
                    <button
                      key={l?.key ?? "off"}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setPerms((p) => ({ ...p, [a.key]: l?.key }))}
                      className={cn(
                        "min-h-9 min-w-12 cursor-pointer rounded-full px-3 text-[13px] font-extrabold whitespace-nowrap",
                        on ? (l ? "bg-a1 text-on-a" : "bg-surface text-ink shadow-[0_1px_3px_color-mix(in_srgb,var(--ink)_10%,transparent)]") : "text-muted-foreground hover:text-ink"
                      )}
                    >
                      {l ? l.label : "Off"}
                    </button>
                  )
                })}
              </span>
            </div>
          )
        })}
      </div>
      <p className="rounded-xl bg-surface2 p-3 text-xs leading-normal font-medium text-muted-foreground">
        Each level includes the ones before it. Only admins can change roles, and nobody with a role can make admins.
      </p>
      <SubmitButton>{role ? "Save" : "Make Role"}</SubmitButton>
    </form>
  )
}

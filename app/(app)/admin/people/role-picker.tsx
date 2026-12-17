"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { ArrowRightLeft, Loader2 } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Pick } from "@/components/ui/pick"
import type { AdminState } from "../actions"
import { RowMenu, type MenuAction } from "../forms"

/** A role someone can be given: "WORKER", "ADMIN" or "role:<id>", with a line on what it means. */
export type RoleOption = { value: string; label: string; hint: string }

/**
 * The role on the navy invite card: Worker / Admin as a two-way switch, or a dropdown once there are roles of your
 * own (or when only some can be handed out).
 */
export function RolePicker({ options }: { options: RoleOption[] }) {
  const [role, setRole] = useState("WORKER")
  const picked = options.find((o) => o.value === role) ?? options[0]
  const simple = options.length === 2 && options.every((o) => o.value === "WORKER" || o.value === "ADMIN")
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="pb-1.5 text-xs font-bold text-hero-muted">Role</legend>
      {simple ? (
        <>
          <input type="hidden" name="role" value={role} />
          <div className="grid grid-cols-2 gap-1.5 rounded-full bg-white/10 p-1">
            {options.map((r) => (
              <button
                key={r.value}
                type="button"
                aria-pressed={role === r.value}
                onClick={() => setRole(r.value)}
                className={cn("min-h-10 cursor-pointer rounded-full text-sm font-extrabold", role === r.value ? "bg-a3 text-on-a" : "text-hero-ink")}
              >
                {r.label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <Pick name="role" value={role} onValueChange={setRole} aria-label="Role" className="border-0 bg-surface font-bold" options={options.map((o) => ({ value: o.value, label: o.label }))} />
      )}
      <span className="text-xs leading-normal text-hero-muted">{picked?.hint}</span>
    </fieldset>
  )
}

/** A person's ⋯ menu with Change Role at the top, which opens a dialog to pick from the roles they may be given. */
export function PersonMenu({
  label,
  name,
  current,
  options,
  setRole,
  items,
}: {
  label: string
  name: string
  current: string
  options: RoleOption[] | null
  setRole: (value: string) => Promise<AdminState>
  items: MenuAction[]
}) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(current)
  const [pending, start] = useTransition()
  const picked = options?.find((o) => o.value === value)
  const all: MenuAction[] = options
    ? [
        {
          label: "Change Role",
          icon: <ArrowRightLeft />,
          run: async () => {
            setValue(current)
            setOpen(true)
          },
        },
        ...items,
      ]
    : items
  return (
    <>
      <RowMenu label={label} items={all} />
      {options ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="rounded-3xl sm:max-w-md">
            <DialogTitle className="text-lg font-extrabold">{name}&apos;s Role</DialogTitle>
            <DialogDescription>It applies straight away, the next time they open a page.</DialogDescription>
            <Pick value={value} onValueChange={setValue} aria-label="Role" options={options.map((o) => ({ value: o.value, label: o.label }))} />
            {picked ? <p className="text-[13px] leading-normal text-muted-foreground">{picked.hint}</p> : null}
            <Button
              disabled={pending || value === current}
              onClick={() =>
                start(async () => {
                  const r = await setRole(value)
                  if (r?.error) toast.error(r.error)
                  else {
                    if (r?.ok) toast.success(r.ok)
                    setOpen(false)
                  }
                })
              }
            >
              {pending ? <Loader2 className="animate-spin" /> : null}
              Save
            </Button>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  )
}

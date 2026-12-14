"use client"

import { useState, useTransition } from "react"
import { Eye, EyeOff, Loader2, MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import type { AdminState } from "../actions"
import { ActionForm, SubmitButton } from "../forms"

/**
 * The ⋯ at the end of a job's row (the same menu as Docket's): Edit, Hide or Show Again, and Delete for a job
 * nothing has been booked to. Edit opens its dialog from the menu.
 */
export function JobMenu({
  code,
  name,
  hidden,
  canDelete,
  edit,
  setHidden,
  remove,
}: {
  code: string
  name: string
  hidden: boolean
  canDelete: boolean
  edit: (s: AdminState, f: FormData) => Promise<AdminState>
  setHidden: (hidden: boolean) => Promise<void>
  remove: () => Promise<AdminState>
}) {
  const label = [code, name].filter(Boolean).join(" · ")
  const [editing, setEditing] = useState(false)
  const [pending, start] = useTransition()

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Options for ${label}`} disabled={pending} className="flex-none">
            {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => start(() => setHidden(!hidden))}>
            {hidden ? <Eye /> : <EyeOff />}
            {hidden ? "Show Again" : "Hide"}
          </DropdownMenuItem>
          {canDelete ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => {
                  if (!window.confirm(`Delete ${label}?`)) return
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
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="rounded-3xl sm:max-w-md">
          <DialogTitle className="text-lg font-extrabold">Edit Job or Site</DialogTitle>
          <DialogDescription>Timesheets not yet sent show the new name. Sent ones keep the name they went out with. Use a name already on the list to merge the two.</DialogDescription>
          <ActionForm action={edit}>
            <label className="flex flex-col gap-1.5 text-xs font-bold">
              Job number
              <Input name="code" defaultValue={code} placeholder="e.g. J-2214" />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold">
              Name or site
              <Input name="name" defaultValue={name} placeholder="e.g. St Vincents Hospital" />
            </label>
            <SubmitButton>Save</SubmitButton>
          </ActionForm>
        </DialogContent>
      </Dialog>
    </>
  )
}

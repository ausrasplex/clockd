"use client"

import { Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { AdminState } from "../actions"
import { ActionForm, SubmitButton } from "../forms"

/** Rename a job or site. Typing a name that's already on the list merges the two. */
export function EditJob({ code, name, action }: { code: string; name: string; action: (s: AdminState, f: FormData) => Promise<AdminState> }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="xs" aria-label={`Edit ${[code, name].filter(Boolean).join(" · ")}`}>
          <Pencil />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogTitle className="text-lg font-extrabold">Edit Job or Site</DialogTitle>
        <DialogDescription>Timesheets not yet sent show the new name. Sent ones keep the name they went out with. Use a name already on the list to merge the two.</DialogDescription>
        <ActionForm action={action}>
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
  )
}

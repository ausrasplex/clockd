"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Check, Loader2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { approveLeave, declineLeave } from "../../leave/actions"

/** Approve or Decline a request, side by side at the bottom of its card, with an optional reason above (they see it). */
export function Decide({ id, name }: { id: string; name: string }) {
  const [note, setNote] = useState("")
  const [pending, start] = useTransition()
  const [which, setWhich] = useState<"approve" | "decline" | null>(null)
  const run = (approve: boolean) => {
    setWhich(approve ? "approve" : "decline")
    start(async () => {
      const res = approve ? await approveLeave(id, note) : await declineLeave(id, note)
      if (res?.error) toast.error(res.error)
      else if (res?.ok) toast.success(res.ok)
    })
  }
  return (
    <div className="flex flex-col gap-2.5">
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason or note (optional)" aria-label={`Note to ${name}`} maxLength={300} />
      <div className="grid grid-cols-2 gap-2">
        <Button disabled={pending} onClick={() => run(true)}>
          {pending && which === "approve" ? <Loader2 className="animate-spin" /> : <Check />}
          Approve
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => run(false)}>
          {pending && which === "decline" ? <Loader2 className="animate-spin" /> : <X />}
          Decline
        </Button>
      </div>
    </div>
  )
}

"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Check, Loader2, PackageCheck, Truck, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { WorkwearStatus } from "@/lib/workwear"
import { setRequestStatus } from "../../workwear/actions"

/**
 * The buttons under a request: Ordered, Handed Over or Decline (a new request), or Handed Over or Decline (an ordered
 * one), with an optional note above that they see.
 */
export function Decide({ id, name, status }: { id: string; name: string; status: "REQUESTED" | "ORDERED" }) {
  const [note, setNote] = useState("")
  const [pending, start] = useTransition()
  const [which, setWhich] = useState<WorkwearStatus | null>(null)
  const run = (to: WorkwearStatus) => {
    if (to === "DECLINED" && !window.confirm(`Decline ${name}'s request?`)) return
    setWhich(to)
    start(async () => {
      const res = await setRequestStatus(id, to, note)
      if (res?.error) toast.error(res.error)
      else if (res?.ok) toast.success(res.ok)
    })
  }
  const icon = (to: WorkwearStatus, Icon: typeof Check) => (pending && which === to ? <Loader2 className="animate-spin" /> : <Icon />)
  return (
    <div className="flex flex-col gap-2.5">
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note to them (optional), e.g. Ready to collect Friday" aria-label={`Note to ${name}`} maxLength={300} />
      <div className={status === "REQUESTED" ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-2"}>
        {status === "REQUESTED" ? (
          <Button size="sm" disabled={pending} onClick={() => run("ORDERED")} className="px-2">
            {icon("ORDERED", Truck)}
            Ordered
          </Button>
        ) : null}
        <Button size="sm" variant={status === "REQUESTED" ? "outline" : "default"} disabled={pending} onClick={() => run("GIVEN")} className="px-2">
          {icon("GIVEN", PackageCheck)}
          Handed Over
        </Button>
        <Button size="sm" variant="destructive" disabled={pending} onClick={() => run("DECLINED")} className="px-2">
          {icon("DECLINED", X)}
          Decline
        </Button>
      </div>
    </div>
  )
}

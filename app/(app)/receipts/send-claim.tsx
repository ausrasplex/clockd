"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Loader2, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { sendClaim } from "./actions"

/** Send Claim, with a second press to confirm (like Send on a timesheet). */
export function SendClaim({ claimId, sendTo, disabled, again }: { claimId: string; sendTo: string; disabled: boolean; again: boolean }) {
  const [confirm, setConfirm] = useState(false)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-2">
      {confirm ? <p className="rounded-xl bg-a3 px-3.5 py-2.5 text-[13px] font-semibold text-on-a">Send these receipts to {sendTo || "accounts"}? They lock once sent; an admin can still change them.</p> : null}
      <div className="flex gap-2">
        {confirm ? (
          <Button variant="outline" className="border-0 bg-white text-ink hover:bg-white/90" onClick={() => setConfirm(false)} disabled={pending}>
            Not Yet
          </Button>
        ) : null}
        <Button
          className="flex-1 bg-a3 text-on-a hover:bg-a3/90"
          disabled={disabled || pending}
          onClick={() => {
            if (!confirm) return setConfirm(true)
            start(async () => {
              const res = await sendClaim(claimId)
              if (res?.error) toast.error(res.error)
              else if (res?.ok) toast.success(res.ok)
              setConfirm(false)
            })
          }}
        >
          {pending ? <Loader2 className="animate-spin" /> : <Send />}
          {confirm ? "Yes, Send" : again ? "Send Again" : "Send Claim"}
        </Button>
      </div>
    </div>
  )
}

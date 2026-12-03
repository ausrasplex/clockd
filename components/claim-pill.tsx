import { cn } from "cn"

const PILL = {
  DRAFT: ["Not sent", "bg-bg text-muted-foreground"],
  SENT: ["Sent", "bg-a1 text-on-a"],
  SENT_BACK: ["Sent back", "bg-danger-soft text-danger"],
  PAID: ["Paid", "bg-a3 text-on-a"],
} as const

export function ClaimPill({ status, className }: { status: keyof typeof PILL; className?: string }) {
  const [label, cls] = PILL[status]
  return <span className={cn("flex-none rounded-full px-2.5 py-1 text-[11px] font-extrabold", cls, className)}>{label}</span>
}

import { cn } from "cn"
import { showHours } from "@/lib/hours"
import { leaveTotal, type LeaveDay } from "@/lib/leave-days"

const PILL = {
  PENDING: ["Waiting for approval", "bg-a2 text-on-a"],
  APPROVED: ["Approved", "bg-a3 text-on-a"],
  DECLINED: ["Declined", "bg-danger-soft text-danger"],
  CANCELLED: ["Cancelled", "bg-bg text-muted-foreground"],
} as const

export function LeavePill({ status }: { status: keyof typeof PILL }) {
  const [label, cls] = PILL[status]
  return <span className={cn("flex-none rounded-full px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap", cls)}>{label}</span>
}

/** The span and hours of a request: "Mon 14 Dec – Wed 16 Dec · 3 days · 22.8h" */
export function leaveLine(span: string, days: LeaveDay[]) {
  return `${span} · ${days.length} day${days.length === 1 ? "" : "s"} · ${showHours(leaveTotal(days))}h`
}

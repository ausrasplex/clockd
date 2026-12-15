import { cn } from "cn"
import { WORKWEAR_STATUS, type WorkwearStatus } from "@/lib/workwear"

export function RequestPill({ status }: { status: WorkwearStatus }) {
  const [label, cls] = WORKWEAR_STATUS[status]
  return <span className={cn("flex-none rounded-full px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap", cls)}>{label}</span>
}

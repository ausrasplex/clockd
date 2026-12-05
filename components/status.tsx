import { cn } from "cn"
import { fromDb, today } from "@/lib/hours"

type S = { status: string; emailStatus?: string | null; amendedAt?: Date | null; periodStart?: Date }

/** The status pill: Draft (or Planned, for a period that hasn't started), Sent, Amended by admin, Sent back, and email failures. */
export function StatusPill({ sheet, className }: { sheet: S; className?: string }) {
  const [label, cls] =
    sheet.status === "DRAFT"
      ? sheet.periodStart && fromDb(sheet.periodStart) > today()
        ? ["Planned", "bg-t1 text-on-a"]
        : ["Draft", "bg-bg text-muted-foreground"]
      : sheet.status === "SENT_BACK"
        ? ["Sent back", "bg-danger-soft text-danger"]
        : sheet.emailStatus === "FAILED"
          ? ["Email failed", "bg-danger-soft text-danger"]
          : sheet.amendedAt
            ? ["Amended", "bg-a2 text-on-a"]
            : ["Sent", "bg-[#e4f5ea] text-[#17663d] dark:bg-[#17663d]/30 dark:text-[#9fe3b8]"]
  return <span className={cn("inline-flex flex-none items-center rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap", cls, className)}>{label}</span>
}

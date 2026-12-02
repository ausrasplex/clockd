import { cn } from "cn"

type S = { status: string; emailStatus?: string | null; amendedAt?: Date | null }

/** The status pill: Draft, Sent, Amended by admin, Sent back, and email failures. */
export function StatusPill({ sheet, className }: { sheet: S; className?: string }) {
  const [label, cls] =
    sheet.status === "DRAFT"
      ? ["Draft", "bg-bg text-muted-foreground"]
      : sheet.status === "SENT_BACK"
        ? ["Sent back", "bg-danger-soft text-danger"]
        : sheet.emailStatus === "FAILED"
          ? ["Email failed", "bg-danger-soft text-danger"]
          : sheet.amendedAt
            ? ["Amended", "bg-a2 text-on-a"]
            : ["Sent", "bg-[#e4f5ea] text-[#17663d] dark:bg-[#17663d]/30 dark:text-[#9fe3b8]"]
  return <span className={cn("inline-flex flex-none items-center rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap", cls, className)}>{label}</span>
}

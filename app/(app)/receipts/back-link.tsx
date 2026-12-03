import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import { Button } from "@/components/ui/button"

export function BackLink({ href = "/receipts", label = "Back to Receipts" }: { href?: string; label?: string }) {
  return (
    <Button asChild variant="outline" size="icon-sm" aria-label={label}>
      <Link href={href}>
        <ChevronLeft />
      </Link>
    </Button>
  )
}

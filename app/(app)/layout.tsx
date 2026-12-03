import { AppShell } from "@/components/shell/app-shell"
import { requireUser } from "@/lib/dal"
import { getSettings } from "@/lib/settings"

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await requireUser()
  const s = await getSettings()
  return (
    <AppShell me={me} noun={s.periodDays === 14 ? "Fortnight" : "Week"} receipts={s.receiptsOn}>
      {children}
    </AppShell>
  )
}

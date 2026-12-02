import { AppShell } from "@/components/shell/app-shell"
import { requireUser } from "@/lib/dal"

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await requireUser()
  return <AppShell me={me}>{children}</AppShell>
}

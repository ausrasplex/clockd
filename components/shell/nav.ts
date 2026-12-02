import { CalendarClock, ClipboardList, Home, ListChecks, Settings, Users, UserRound, Wrench } from "lucide-react"

export type NavItem = { href: string; label: string; icon: typeof Home; admin?: boolean }

export const NAV: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/week", label: "This week", icon: CalendarClock },
  { href: "/timesheets", label: "My timesheets", icon: ClipboardList },
  { href: "/admin", label: "All timesheets", icon: ListChecks, admin: true },
  { href: "/admin/people", label: "People", icon: Users, admin: true },
  { href: "/admin/jobs", label: "Jobs & sites", icon: Wrench, admin: true },
  { href: "/admin/settings", label: "Settings", icon: Settings, admin: true },
  { href: "/me", label: "Me", icon: UserRound },
]

/** The phone tab bar: the worker pages, plus Admin for admins. */
export const TABS: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/week", label: "This week", icon: CalendarClock },
  { href: "/timesheets", label: "Timesheets", icon: ClipboardList },
  { href: "/admin", label: "Admin", icon: ListChecks, admin: true },
  { href: "/me", label: "Me", icon: UserRound },
]

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/"
  if (href === "/admin") return pathname === "/admin" || pathname.startsWith("/admin/timesheets")
  return pathname === href || pathname.startsWith(href + "/")
}

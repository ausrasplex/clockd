import { CalendarClock, ClipboardList, FileText, Home, ListChecks, Settings, Users, UserRound, Wrench } from "lucide-react"


export type NavItem = { href: string; label: string; icon: typeof Home; admin?: boolean }

export const NAV: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/week", label: "This Week", icon: CalendarClock },
  { href: "/timesheets", label: "My Timesheets", icon: ClipboardList },
  { href: "/admin", label: "All Timesheets", icon: ListChecks, admin: true },
  { href: "/admin/people", label: "People", icon: Users, admin: true },
  { href: "/admin/jobs", label: "Jobs & Sites", icon: Wrench, admin: true },
  { href: "/admin/settings", label: "Settings", icon: Settings, admin: true },
  { href: "/admin/layouts", label: "PDF Layouts", icon: FileText, admin: true },
  { href: "/me", label: "Me", icon: UserRound },
]

/** The phone tab bar. Workers end on Me; admins get All Timesheets as Admin, and More (MORE, below) for the rest. */
export const TABS: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/week", label: "This Week", icon: CalendarClock },
  { href: "/timesheets", label: "Timesheets", icon: ClipboardList },
  { href: "/admin", label: "Admin", icon: ListChecks, admin: true },
]

/** What admins' More opens on a phone: the pages with no tab of their own. */
export const MORE: NavItem[] = [
  { href: "/admin/people", label: "People", icon: Users },
  { href: "/admin/jobs", label: "Jobs & Sites", icon: Wrench },
  { href: "/admin/settings", label: "Settings", icon: Settings },
  { href: "/admin/layouts", label: "PDF Layouts", icon: FileText },
  { href: "/me", label: "Me", icon: UserRound },
]

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/"
  if (href === "/admin") return pathname === "/admin" || pathname.startsWith("/admin/timesheets")
  return pathname === href || pathname.startsWith(href + "/")
}

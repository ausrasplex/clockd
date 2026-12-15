import { CalendarCheck, Shirt, CalendarClock, ClipboardList, FileText, Home, ListChecks, Mail, Plane, Receipt, ReceiptText, Settings, Users, UserRound, Wrench } from "lucide-react"


/** admin: admins only. receipts: only when receipts are switched on in Settings. */
export type NavItem = { href: string; label: string; icon: typeof Home; admin?: boolean; receipts?: boolean }

export const NAV: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/week", label: "This Week", icon: CalendarClock },
  { href: "/timesheets", label: "My Timesheets", icon: ClipboardList },
  { href: "/receipts", label: "My Receipts", icon: Receipt, receipts: true },
  { href: "/leave", label: "My Leave", icon: Plane },
  { href: "/workwear", label: "My Workwear", icon: Shirt },
  { href: "/admin", label: "All Timesheets", icon: ListChecks, admin: true },
  { href: "/admin/claims", label: "All Claims", icon: ReceiptText, admin: true, receipts: true },
  { href: "/admin/leave", label: "All Leave", icon: CalendarCheck, admin: true },
  { href: "/admin/workwear", label: "All Workwear", icon: Shirt, admin: true },
  { href: "/admin/people", label: "People", icon: Users, admin: true },
  { href: "/admin/jobs", label: "Jobs & Sites", icon: Wrench, admin: true },
  { href: "/admin/settings", label: "Settings", icon: Settings, admin: true },
  { href: "/admin/layouts", label: "PDF Layouts", icon: FileText, admin: true },
  { href: "/admin/emails", label: "Email Templates", icon: Mail, admin: true },
  { href: "/me", label: "Me", icon: UserRound },
]

/**
 * The phone tab bar, then Me (workers) or More (admins). With receipts on, Receipts takes the fourth tab and admins
 * find All Timesheets and All Claims in More; with them off, admins keep the Admin tab.
 */
export function tabsFor(admin: boolean, receipts: boolean): NavItem[] {
  const tabs: NavItem[] = [
    { href: "/", label: "Home", icon: Home },
    { href: "/week", label: "This Week", icon: CalendarClock },
    { href: "/timesheets", label: "Timesheets", icon: ClipboardList },
  ]
  if (receipts) tabs.push({ href: "/receipts", label: "Receipts", icon: Receipt })
  else if (admin) tabs.push({ href: "/admin", label: "Admin", icon: ListChecks })
  return tabs
}

/** What admins' More opens on a phone: the pages with no tab of their own. */
export function moreFor(receipts: boolean): NavItem[] {
  return receipts
    ? [
        { href: "/admin", label: "All Timesheets", icon: ListChecks },
        { href: "/admin/claims", label: "All Claims", icon: ReceiptText },
        ...MORE,
      ]
    : MORE
}

const MORE: NavItem[] = [
  { href: "/admin/leave", label: "All Leave", icon: CalendarCheck },
  { href: "/leave", label: "My Leave", icon: Plane },
  { href: "/admin/workwear", label: "All Workwear", icon: Shirt },
  { href: "/workwear", label: "My Workwear", icon: Shirt },
  { href: "/admin/people", label: "People", icon: Users },
  { href: "/admin/jobs", label: "Jobs & Sites", icon: Wrench },
  { href: "/admin/settings", label: "Settings", icon: Settings },
  { href: "/admin/layouts", label: "PDF Layouts", icon: FileText },
  { href: "/admin/emails", label: "Email Templates", icon: Mail },
  { href: "/me", label: "Me", icon: UserRound },
]

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/"
  if (href === "/admin") return pathname === "/admin" || pathname.startsWith("/admin/timesheets")
  return pathname === href || pathname.startsWith(href + "/")
}

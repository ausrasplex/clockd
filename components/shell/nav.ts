import { CalendarCheck, Shirt, CalendarClock, ClipboardList, FileText, Home, ListChecks, Mail, Plane, Receipt, ReceiptText, Settings, ShieldCheck, Users, UserRound, Wrench } from "lucide-react"
import { allows, type AreaKey, type Perms } from "@/lib/roles"

/**
 * area: an admin page, shown to admins and to people whose role reaches that area (lib/roles.ts). admin: admins only.
 * receipts: only when receipts are switched on in Settings.
 */
export type NavItem = { href: string; label: string; icon: typeof Home; area?: AreaKey; admin?: boolean; receipts?: boolean }

/** What the nav needs to know about someone: whether they're an admin, and what their role lets them see. */
export type Access = { admin: boolean; perms: Perms }

export const shows = (n: NavItem, a: Access) => (n.admin ? a.admin : n.area ? allows(a.perms, n.area) : true)
/** The admin side of the nav: a line goes above the first one. */
export const isAdminItem = (n: NavItem) => Boolean(n.admin || n.area)

export const NAV: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/week", label: "This Week", icon: CalendarClock },
  { href: "/timesheets", label: "My Timesheets", icon: ClipboardList },
  { href: "/receipts", label: "My Receipts", icon: Receipt, receipts: true },
  { href: "/leave", label: "My Leave", icon: Plane },
  { href: "/workwear", label: "My Workwear", icon: Shirt },
  { href: "/admin", label: "All Timesheets", icon: ListChecks, area: "timesheets" },
  { href: "/admin/claims", label: "All Claims", icon: ReceiptText, area: "claims", receipts: true },
  { href: "/admin/leave", label: "All Leave", icon: CalendarCheck, area: "leave" },
  { href: "/admin/workwear", label: "All Workwear", icon: Shirt, area: "workwear" },
  { href: "/admin/people", label: "People", icon: Users, area: "people" },
  { href: "/admin/roles", label: "Roles", icon: ShieldCheck, admin: true },
  { href: "/admin/jobs", label: "Jobs & Sites", icon: Wrench, area: "jobs" },
  { href: "/admin/settings", label: "Settings", icon: Settings, area: "settings" },
  { href: "/admin/layouts", label: "PDF Layouts", icon: FileText, area: "layouts" },
  { href: "/admin/emails", label: "Email Templates", icon: Mail, area: "emails" },
  { href: "/me", label: "Me", icon: UserRound },
]

/**
 * The phone tab bar, then Me (workers) or More (anyone with an admin page). With receipts on, Receipts takes the
 * fourth tab and All Timesheets and All Claims move into More; with them off, people who see timesheets keep the Admin tab.
 */
export function tabsFor(a: Access, receipts: boolean): NavItem[] {
  const tabs: NavItem[] = [
    { href: "/", label: "Home", icon: Home },
    { href: "/week", label: "This Week", icon: CalendarClock },
    { href: "/timesheets", label: "Timesheets", icon: ClipboardList },
  ]
  if (receipts) tabs.push({ href: "/receipts", label: "Receipts", icon: Receipt })
  else if (allows(a.perms, "timesheets")) tabs.push({ href: "/admin", label: "Admin", icon: ListChecks })
  return tabs
}

/** What More opens on a phone: the pages they can use that have no tab of their own. */
export function moreFor(a: Access, receipts: boolean): NavItem[] {
  const items: NavItem[] = receipts
    ? [
        { href: "/admin", label: "All Timesheets", icon: ListChecks, area: "timesheets" },
        { href: "/admin/claims", label: "All Claims", icon: ReceiptText, area: "claims" },
        ...MORE,
      ]
    : MORE
  return items.filter((n) => shows(n, a))
}

const MORE: NavItem[] = [
  { href: "/admin/leave", label: "All Leave", icon: CalendarCheck, area: "leave" },
  { href: "/leave", label: "My Leave", icon: Plane },
  { href: "/admin/workwear", label: "All Workwear", icon: Shirt, area: "workwear" },
  { href: "/workwear", label: "My Workwear", icon: Shirt },
  { href: "/admin/people", label: "People", icon: Users, area: "people" },
  { href: "/admin/roles", label: "Roles", icon: ShieldCheck, admin: true },
  { href: "/admin/jobs", label: "Jobs & Sites", icon: Wrench, area: "jobs" },
  { href: "/admin/settings", label: "Settings", icon: Settings, area: "settings" },
  { href: "/admin/layouts", label: "PDF Layouts", icon: FileText, area: "layouts" },
  { href: "/admin/emails", label: "Email Templates", icon: Mail, area: "emails" },
  { href: "/me", label: "Me", icon: UserRound },
]

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/"
  if (href === "/admin") return pathname === "/admin" || pathname.startsWith("/admin/timesheets")
  return pathname === href || pathname.startsWith(href + "/")
}

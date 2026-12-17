"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "cn"
import { ChevronRight, LogOut, Menu, UserRound } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { signOut } from "@/app/(auth)/actions"
import { anyAdminArea } from "@/lib/roles"
import { NAV, isActive, isAdminItem, moreFor, shows, tabsFor, type Access, type NavItem } from "./nav"

export function SideNav({ access, noun, receipts }: { access: Access; noun: string; receipts: boolean }) {
  const pathname = usePathname()
  const items = NAV.filter((n) => shows(n, access) && (receipts || !n.receipts)).map((n) => named(n, noun))
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((n, i) => (
        <li key={n.href} className={cn(isAdminItem(n) && !(items[i - 1] && isAdminItem(items[i - 1])) && "mt-4 border-t border-line pt-4")}>
          <Link
            href={n.href}
            aria-current={isActive(pathname, n.href) ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-md px-3.5 text-sm font-semibold",
              isActive(pathname, n.href)
                ? "bg-surface text-ink shadow-[0_1px_3px_color-mix(in_srgb,var(--ink)_8%,transparent)]"
                : "text-muted-foreground hover:bg-[color-mix(in_srgb,var(--ink)_7%,transparent)] hover:text-ink"
            )}
          >
            <n.icon className="size-5" />
            {n.label}
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function TabNav({ access, name, noun, receipts }: { access: Access; name: string; noun: string; receipts: boolean }) {
  const pathname = usePathname()
  const more = moreFor(access, receipts)
  // the phone tab is narrow: "This Week", or just "Fortnight"
  const items = tabsFor(access, receipts).map((n) => (n.href === "/week" && noun === "Fortnight" ? { ...n, label: "Fortnight" } : named(n, noun)))
  return (
    <ul className="flex justify-between gap-0.5">
      {items.map((n) => (
        <li key={n.href} className="flex-1">
          <TabLink item={n} on={isActive(pathname, n.href) || (n.href === "/admin" && pathname.startsWith("/admin/timesheets"))} />
        </li>
      ))}
      <li className="flex-1">
        {access.admin || anyAdminArea(access.perms) ? (
          <MoreMenu name={name} items={more} on={more.some((m) => isActive(pathname, m.href) || (m.href === "/admin" && pathname.startsWith("/admin/timesheets")))} />
        ) : (
          <TabLink item={{ href: "/me", label: "Me", icon: UserRound }} on={isActive(pathname, "/me")} />
        )}
      </li>
    </ul>
  )
}

/** Admins (and custom roles) on a phone: More opens a sheet with the pages that have no tab (People, Jobs & Sites, Settings, Me). */
function MoreMenu({ name, on, items }: { name: string; on: boolean; items: NavItem[] }) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className={cn(
          "flex min-h-15 w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md px-0.5 py-1.5 text-[11px] font-semibold",
          on || open ? "bg-nav-on text-ink" : "text-muted-foreground"
        )}
      >
        <Menu className="size-5" />
        More
      </DialogTrigger>
      <DialogContent className="top-auto bottom-3 flex max-h-[calc(100dvh-1.5rem)] max-w-[calc(100%-1.5rem)] translate-y-0 flex-col rounded-3xl p-4 sm:max-w-sm">
        <DialogTitle className="px-2 pt-1 text-lg font-extrabold">More</DialogTitle>
        <DialogDescription className="-mt-2 px-2 text-xs">Signed in as {name}</DialogDescription>
        {/* fits the screen: the list scrolls (admins have a long one), the title and Sign Out stay put */}
        <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-1">
          {items.map((m) => (
            <li key={m.href}>
              <Link
                href={m.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(pathname, m.href) ? "page" : undefined}
                className={cn(
                  "flex min-h-13 items-center gap-3 rounded-xl px-3 text-[15px] font-bold",
                  isActive(pathname, m.href) ? "bg-nav-on" : "hover:bg-surface2"
                )}
              >
                <span className="flex size-9 items-center justify-center rounded-full bg-surface2">
                  <m.icon className="size-[18px]" />
                </span>
                <span className="flex-1">{m.label}</span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
        <form action={signOut} className="border-t border-line pt-2">
          <button type="submit" className="flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-[15px] font-bold text-danger hover:bg-danger-soft">
            <span className="flex size-9 items-center justify-center rounded-full bg-danger-soft">
              <LogOut className="size-[18px]" />
            </span>
            Sign Out
          </button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** "This Week" or "This Fortnight", by the timesheet period. */
const named = (n: NavItem, noun: string): NavItem => (n.href === "/week" ? { ...n, label: `This ${noun}` } : n)

function TabLink({ item, on }: { item: NavItem; on: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={on ? "page" : undefined}
      className={cn("flex min-h-15 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 py-1.5 text-[11px] font-semibold", on ? "bg-nav-on text-ink" : "text-muted-foreground")}
    >
      <item.icon className="size-5" />
      {item.label}
    </Link>
  )
}

"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "cn"
import { NAV, TABS, isActive, type NavItem } from "./nav"

export function SideNav({ admin }: { admin: boolean }) {
  const pathname = usePathname()
  const items = NAV.filter((n) => admin || !n.admin)
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((n, i) => (
        <li key={n.href} className={cn(admin && n.admin && !items[i - 1]?.admin && "mt-4 border-t border-line pt-4")}>
          <Link
            href={n.href}
            aria-current={isActive(pathname, n.href) ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-md px-3.5 text-sm font-semibold",
              isActive(pathname, n.href)
                ? "bg-nav-on text-ink"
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

export function TabNav({ admin }: { admin: boolean }) {
  const pathname = usePathname()
  const items = TABS.filter((n) => admin || !n.admin)
  return (
    <ul className="flex justify-between gap-0.5">
      {items.map((n) => (
        <li key={n.href} className="flex-1">
          <TabLink item={n} on={isActive(pathname, n.href) || (n.href === "/admin" && pathname.startsWith("/admin"))} />
        </li>
      ))}
    </ul>
  )
}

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

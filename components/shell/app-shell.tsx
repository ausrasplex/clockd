import Link from "next/link"
import { Logo, Mark } from "@/components/brand/logo"
import { Initials } from "./initials"
import { SideNav, TabNav } from "./nav-links"
import type { Me } from "@/lib/dal"

const VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.1.0"

/**
 * The Soft layout (as in Docket and Folio): a 224px sidebar on desktop, a bottom tab bar on phones.
 * Content is capped at 1100px; padding 32px on desktop, 16px on phones.
 */
export function AppShell({ me, noun, receipts, children }: { me: Me; noun: string; receipts: boolean; children: React.ReactNode }) {
  const access = { admin: me.role === "ADMIN", perms: me.perms }
  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink desk:flex-row">
      {/* the screen's height: the logo stays put and the menu scrolls under it when it's taller than the window */}
      <aside className="sticky top-0 z-30 hidden h-dvh w-56 flex-none flex-col gap-7 self-start border-r border-line pt-7 print:hidden! desk:flex">
        <Link href="/" className="mx-[18px] flex-none px-2" aria-label="Clock'd home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-[18px] pb-7">
          <SideNav access={access} noun={noun} receipts={receipts} />
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex-1 px-4 pb-6 desk:px-8 desk:pb-12 print:p-0">
          <header className="sticky top-0 z-20 -mx-4 mb-1 flex items-center gap-2.5 border-b border-line bg-[color-mix(in_srgb,var(--bg)_72%,transparent)] px-4 py-2.5 backdrop-blur-[16px] desk:hidden print:hidden">
            <Link href="/" aria-label="Clock'd home">
              <Mark size={40} />
            </Link>
            <span className="text-lg font-bold">Clock&apos;d</span>
            <Link href="/me" aria-label="Me" className="ml-auto rounded-full">
              <Initials name={me.name} size={40} />
            </Link>
          </header>
          {children}
        </main>
        <footer className="mx-4 border-t border-line py-4 text-center text-xs font-medium text-muted-foreground print:hidden desk:mx-8">Clock&apos;d © v{VERSION}</footer>
      </div>

      <nav aria-label="Main" className="sticky bottom-0 z-25 border-t border-line bg-surface px-2 py-1.5 print:hidden desk:hidden">
        <TabNav access={access} name={me.name} noun={noun} receipts={receipts} />
      </nav>
    </div>
  )
}

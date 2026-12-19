"use client"

import * as React from "react"
import Link from "next/link"
import { Dialog as D } from "radix-ui"
import { SlidersHorizontal, X } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"

/**
 * The Filter button that sits beside a list's search bar, and the dialog it opens with the list's filters.
 *
 * Goes inside the list's plain GET <form>. The dialog isn't portalled and stays mounted while closed (just
 * hidden), so its fields always post with the form: pressing Enter in the search keeps the filters, and
 * Apply sends the search along with them.
 */
export function FilterDialog({
  active = 0,
  clearHref,
  children,
}: {
  /** how many filters are set away from their default: shown on the button */
  active?: number
  /** where "Clear filters" goes (keeps the search) */
  clearHref?: string
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)
  return (
    // non-modal: a modal Radix dialog locks scrolling and hides the page from screen readers whenever it's
    // mounted, open or not. A press outside (the backdrop) still closes it, and Escape too.
    <D.Root open={open} onOpenChange={setOpen} modal={false}>
      <D.Trigger asChild>
        <Button type="button" className="h-11 min-h-11 flex-none gap-2 px-4" aria-label={active ? `Filter, ${active} set` : "Filter"}>
          <SlidersHorizontal className="size-4" />
          Filter
          {active ? <span className="grid size-5 place-items-center rounded-full bg-a3 text-[11px] font-extrabold text-on-a">{active}</span> : null}
        </Button>
      </D.Trigger>
      <div aria-hidden className={cn("fixed inset-0 isolate z-50 bg-black/45", !open && "hidden")} />
      <D.Content
        forceMount
        className={cn(
          "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-3xl bg-surface p-6 text-sm text-ink shadow-dialog outline-none sm:max-w-md",
          open ? "animate-in fade-in-0 zoom-in-95 duration-100" : "hidden",
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <D.Title className="text-lg font-extrabold">Filters</D.Title>
          <D.Close asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Close">
              <X />
            </Button>
          </D.Close>
        </div>
        <D.Description className="sr-only">Narrow the list down, then press Apply.</D.Description>
        <div className="flex flex-col gap-4">{children}</div>
        <div className="flex items-center justify-between gap-3">
          {clearHref && active ? (
            <Link href={clearHref} className="text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline" onClick={() => setOpen(false)}>
              Clear filters
            </Link>
          ) : (
            <span />
          )}
          <Button type="submit" className="h-11 min-h-11 px-6">
            Apply
          </Button>
        </div>
      </D.Content>
    </D.Root>
  )
}

/** One filter in the dialog: a small label over its field. */
export function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-extrabold tracking-[0.04em] text-muted-foreground uppercase">{label}</span>
      {children}
    </label>
  )
}

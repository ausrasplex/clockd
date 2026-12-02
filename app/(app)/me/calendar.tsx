"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { CalendarPlus, Check, Copy, Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { resetCalendarLink } from "./actions"

/** The calendar link: copy it, or add it straight to Apple, Google or Outlook. */
export function CalendarLink({ url, privateAddress }: { url: string | null; privateAddress: boolean }) {
  const [pending, start] = useTransition()
  const [copied, setCopied] = useState(false)
  const make = (confirm?: string) =>
    start(async () => {
      if (confirm && !window.confirm(confirm)) return
      await resetCalendarLink()
      toast.success(confirm ? "New link made. Add it to your calendar again." : "Link made.")
    })

  if (!url) {
    return (
      <Button onClick={() => make()} disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <CalendarPlus />}
        Create Calendar Link
      </Button>
    )
  }
  const webcal = url.replace(/^https?:/, "webcal:")
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <input readOnly value={url} aria-label="Your calendar link" onFocus={(e) => e.target.select()} className="h-11 min-w-0 flex-1 rounded-md bg-surface2 px-3 text-sm text-muted-foreground" />
        <Button
          variant="outline"
          onClick={async () => {
            await navigator.clipboard.writeText(url)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy Link"}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm">
          <a href={webcal}>Add to Apple Calendar</a>
        </Button>
        <Button asChild variant="outline" size="sm">
          <a href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noopener noreferrer">
            Add to Google Calendar
          </a>
        </Button>
        <Button asChild variant="outline" size="sm">
          <a href={`https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent("Clock'd timesheets")}`} target="_blank" rel="noopener noreferrer">
            Add to Outlook
          </a>
        </Button>
      </div>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-xs leading-normal text-muted-foreground">
        <li>Calendar apps check the link every so often, so a sent timesheet can take a few hours to show as sent.</li>
        <li>Google Calendar ignores the link&apos;s alert: in Google Calendar, open the calendar&apos;s settings and add a notification.</li>
        {privateAddress ? (
          <li className="font-semibold text-danger">
            Clock&apos;d is on a private address, so Google and Outlook can&apos;t reach the link. Apple Calendar on the same network works; for the others, Clock&apos;d needs an address that
            works from the internet.
          </li>
        ) : null}
        <li>Anyone with the link can see your due dates and hours. If it gets out, make a new one.</li>
      </ul>
      <Button variant="ghost" size="sm" className="self-start" disabled={pending} onClick={() => make("Make a new link? The old one stops working, so you'll need to add the new one to your calendar.")}>
        {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
        Make a New Link
      </Button>
    </div>
  )
}

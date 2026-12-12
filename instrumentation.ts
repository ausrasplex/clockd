// Runs once when the server starts: the nightly backup (lib/backup.ts), tidying names, and refreshing public holidays.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const { scheduleBackups } = await import("@/lib/backup")
  scheduleBackups()
  // capitals on names and sites, and typed sites added to the list (quietly: a database that isn't ready yet just skips it)
  const { tidyNames } = await import("@/lib/sites")
  tidyNames().catch((e) => console.warn("Tidying names skipped:", e instanceof Error ? e.message : e))
  // public holidays: the list refreshes weekly from its sources (checked a minute after starting, then twice a day)
  const { refreshIfDue } = await import("@/lib/holidays")
  const check = () => refreshIfDue().catch((e) => console.warn("Public holidays not refreshed:", e instanceof Error ? e.message : e))
  const g = globalThis as unknown as { clockdHolidayTimer?: NodeJS.Timeout }
  if (!g.clockdHolidayTimer) {
    setTimeout(check, 60_000).unref()
    g.clockdHolidayTimer = setInterval(check, 12 * 3_600_000)
    g.clockdHolidayTimer.unref()
  }
}

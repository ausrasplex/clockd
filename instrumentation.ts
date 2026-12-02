// Runs once when the server starts: sets up the nightly backup (lib/backup.ts).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const { scheduleBackups } = await import("@/lib/backup")
  scheduleBackups()
  // capitals on names and sites, and typed sites added to the list (quietly: a database that isn't ready yet just skips it)
  const { tidyNames } = await import("@/lib/sites")
  tidyNames().catch((e) => console.warn("Tidying names skipped:", e instanceof Error ? e.message : e))
}

"use client"

import { useState } from "react"
import { cn } from "cn"

/** Worker / Admin, as a two-way switch on the navy invite card. */
export function RolePicker() {
  const [role, setRole] = useState<"WORKER" | "ADMIN">("WORKER")
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="pb-1.5 text-xs font-bold text-hero-muted">Role</legend>
      <input type="hidden" name="role" value={role} />
      <div className="grid grid-cols-2 gap-1.5 rounded-full bg-white/10 p-1">
        {(["WORKER", "ADMIN"] as const).map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={role === r}
            onClick={() => setRole(r)}
            className={cn("min-h-10 cursor-pointer rounded-full text-sm font-extrabold", role === r ? "bg-a3 text-on-a" : "text-hero-ink")}
          >
            {r === "WORKER" ? "Worker" : "Admin"}
          </button>
        ))}
      </div>
      <span className="text-xs leading-normal text-hero-muted">
        Workers fill in and send their own timesheets. Admins also see everyone&apos;s, edit or send them back, and manage people and settings.
      </span>
    </fieldset>
  )
}

import { Input } from "@/components/ui/input"
import { Recipients } from "@/components/ui/recipients"
import { Panel } from "@/components/shell/page-header"
import { db } from "@/lib/db"
import { showHours } from "@/lib/hours"
import type { SettingsRow } from "@/lib/settings"
import { ActionForm, SubmitButton } from "../forms"
import { saveLeaveSettings } from "../../leave/actions"

const hrs = (m: number | null | undefined) => (m ? showHours(m).replace(/\.0$/, "") : "")

/** Settings › Leave: the hours a leave day fills in, the kinds of leave (and which need an admin), and people's own hours. */
export async function LeavePanel({ s }: { s: SettingsRow }) {
  const [types, people] = await Promise.all([
    db.leaveType.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true, leaveDayMin: true }, orderBy: { name: "asc" } }),
  ])
  return (
    <Panel title="Leave">
      <ActionForm action={saveLeaveSettings}>
        <label className="flex max-w-xs flex-col gap-1.5 text-xs font-bold">
          A leave day fills in (hours)
          <Input name="leaveDay" defaultValue={hrs(s.leaveDayMin)} inputMode="decimal" />
          <span className="font-medium text-muted-foreground">People can change a day&apos;s hours when they apply (half days).</span>
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
            Send leave requests to
            <Recipients name="leaveTo" label="Send leave requests to" defaultValue={s.leaveTo} placeholder="Everyone who approves leave" />
            <span className="font-medium text-muted-foreground">Add as many as you like. Blank: every admin, and anyone whose role can approve leave. Anyone here can open the link, but only they can approve.</span>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
            CC (optional)
            <Recipients name="leaveCc" label="CC leave requests to" defaultValue={s.leaveCc} />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-bold">Kinds of leave</span>
          <ul className="flex flex-col">
            {types.map((t) => (
              <li key={t.id} className="grid grid-cols-1 items-center gap-2 border-t border-line py-2.5 first:border-t-0 sm:grid-cols-[1fr_auto_auto_auto]">
                <Input name={`name_${t.id}`} defaultValue={t.name} aria-label="Name" className={t.active ? "" : "opacity-60"} />
                <label className="flex items-center gap-2 text-[13px] font-semibold">
                  <input type="checkbox" name={`paid_${t.id}`} defaultChecked={t.paid} className="size-[18px] accent-primary" />
                  Paid
                </label>
                <label className="flex items-center gap-2 text-[13px] font-semibold">
                  <input type="checkbox" name={`auto_${t.id}`} defaultChecked={t.autoApprove} className="size-[18px] accent-primary" />
                  Approved straight away
                </label>
                <label className="flex items-center gap-2 text-[13px] font-semibold">
                  <input type="checkbox" name={`active_${t.id}`} defaultChecked={t.active} className="size-[18px] accent-primary" />
                  Offered
                </label>
              </li>
            ))}
            <li className="grid grid-cols-1 items-center gap-2 border-t border-line py-2.5 sm:grid-cols-[1fr_auto_auto]">
              <Input name="name_new" placeholder="Add a kind of leave" aria-label="New kind of leave" />
              <label className="flex items-center gap-2 text-[13px] font-semibold">
                <input type="checkbox" name="paid_new" defaultChecked className="size-[18px] accent-primary" />
                Paid
              </label>
              <label className="flex items-center gap-2 text-[13px] font-semibold">
                <input type="checkbox" name="auto_new" className="size-[18px] accent-primary" />
                Approved straight away
              </label>
            </li>
          </ul>
          <span className="text-xs text-muted-foreground">Paid: its hours count in the total. Unticked, it still shows on the timesheet but stays out of the total. Changing it updates timesheets that haven&apos;t been sent. Approved straight away: unticked, an admin approves or declines it first (it&apos;s emailed to the addresses above). Not offered: kept for past leave, hidden from new requests.</span>
        </div>

        <details className="group rounded-xl bg-surface2 px-3.5 py-2.5">
          <summary className="cursor-pointer text-[13px] font-bold">People with their own hours (part-time)</summary>
          <ul className="mt-2 flex flex-col">
            {people.map((p) => (
              <li key={p.id} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span>
                <Input name={`pp_${p.id}`} defaultValue={hrs(p.leaveDayMin)} placeholder={hrs(s.leaveDayMin)} inputMode="decimal" aria-label={`${p.name}'s leave day hours`} className="w-24 flex-none" />
              </li>
            ))}
          </ul>
          <span className="text-xs text-muted-foreground">Blank uses the hours above.</span>
        </details>
        <SubmitButton>Save</SubmitButton>
      </ActionForm>
    </Panel>
  )
}

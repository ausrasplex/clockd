import { Input } from "@/components/ui/input"
import { TimePicker } from "@/components/ui/time-picker"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Notice } from "@/components/auth-card"
import { requirePerm } from "@/lib/dal"
import { db } from "@/lib/db"
import { AREAS, cleanPerms, rank } from "@/lib/roles"
import { addDays, fromDb, mondayOf, showHours, showTime, today } from "@/lib/hours"
import { getSettings } from "@/lib/settings"
import { ReceiptPanels } from "./receipt-panels"
import { LeavePanel } from "./leave-panel"
import { HolidaysPanel } from "./holidays-panel"
import { layoutFor } from "@/lib/pdf/layouts"
import Link from "next/link"
import { when } from "@/lib/email-html"
import { backUpNow, saveDueSettings, saveEmailSettings, saveFieldSettings, sendTestEmail } from "../actions"
import { backupSettings, backupStatus } from "@/lib/backup"
import { ActionButton, ActionForm, SubmitButton } from "../forms"
import { FieldsForm } from "./fields"
import { Pick } from "@/components/ui/pick"
import { Recipients } from "@/components/ui/recipients"

export const metadata = { title: "Settings · Clock'd" }

const pad = (t: string) => (t.length === 4 ? `0${t}` : t)

/** Days from the period's last day (a Sunday). */
const DUE_DAYS = [
  { v: -3, label: "The last Thursday" },
  { v: -2, label: "The last Friday" },
  { v: -1, label: "The last Saturday" },
  { v: 0, label: "The last Sunday" },
  { v: 1, label: "The Monday after" },
  { v: 2, label: "The Tuesday after" },
]
const REMIND = [
  { v: 0, label: "At the time" },
  { v: 30, label: "30 min before" },
  { v: 60, label: "1 hour before" },
  { v: 120, label: "2 hours before" },
  { v: 240, label: "4 hours before" },
  { v: 1440, label: "1 day before" },
]

function Check({ name, label, checked }: { name: string; label: string; checked: boolean }) {
  return (
    <label className="flex items-center gap-2.5 text-[13px] font-semibold">
      <input type="checkbox" name={name} defaultChecked={checked} className="size-[18px] accent-primary" />
      {label}
    </label>
  )
}

/** Like Field, but a div: the address chips have their own buttons, which a <label> would click. */
function Group({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
      {label}
      {children}
      {hint ? <span className="font-medium text-muted-foreground">{hint}</span> : null}
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold">
      {label}
      {children}
      {hint ? <span className="font-medium text-muted-foreground">{hint}</span> : null}
    </label>
  )
}

export default async function SettingsPage({ searchParams }: PageProps<"/admin/settings">) {
  const me = await requirePerm("settings")
  const sp = await searchParams
  const [roles, admins, workers] =
    me.role === "ADMIN"
      ? await Promise.all([
          db.customRole.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, description: true, perms: true, _count: { select: { users: { where: { active: true } } } } } }),
          db.user.count({ where: { role: "ADMIN", active: true } }),
          db.user.count({ where: { role: "WORKER", customRoleId: null, active: true } }),
        ])
      : [null, 0, 0]
  const s = await getSettings()
  const b = backupSettings()
  const layout = await layoutFor()
  const last = await backupStatus()
  return (
    <>
      <PageHeader title="Settings" />
      <PageBody className="max-w-[760px]">
        {sp.welcome ? <Notice>Welcome! Set where timesheets go and your mail server first, then invite people from People.</Notice> : null}

        <Panel title="Where timesheets go">
          <ActionForm action={saveEmailSettings}>
            <Group label="Send to" hint="Payroll's address. Add as many as you like: press Enter or comma after each.">
              <Recipients name="sendTo" label="Send timesheets to" defaultValue={s.sendTo} placeholder="payroll@yourcompany.com.au" />
            </Group>
            <Group label="CC (optional)">
              <Recipients name="cc" label="CC timesheets to" defaultValue={s.cc} placeholder="office@yourcompany.com.au" />
            </Group>
            <p className="rounded-xl bg-surface2 p-3 text-[13px] leading-normal font-medium">
              The subject, wording and look of every email (logo, colour, footer) are in{" "}
              <Link href="/admin/emails" className="font-bold underline">
                Email Templates
              </Link>
              .
            </p>
            <Check name="copyWorker" label="Send the worker a copy" checked={s.copyWorker} />
            <Check name="attachPdf" label="Attach a PDF" checked={s.attachPdf} />
            <Check name="attachCsv" label="Attach a CSV for payroll import" checked={s.attachCsv} />

            <h3 className="mt-3 border-t border-line pt-4 text-[15px] font-extrabold">Mail server (SMTP)</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr]">
              <Field label="Server">
                <Input name="smtpHost" defaultValue={s.smtpHost} placeholder="smtp.yourprovider.com" />
              </Field>
              <Field label="Port">
                <Input name="smtpPort" defaultValue={s.smtpPort} inputMode="numeric" />
              </Field>
            </div>
            <Check name="smtpSecure" label="Use TLS from the start (usually port 465; leave off for 587)" checked={s.smtpSecure} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Username">
                <Input name="smtpUser" defaultValue={s.smtpUser} autoComplete="off" />
              </Field>
              <Field label="Password" hint={s.smtpPassEnc ? "Saved. Leave blank to keep it." : undefined}>
                <Input name="smtpPass" type="password" autoComplete="new-password" placeholder={s.smtpPassEnc ? "••••••••" : ""} />
              </Field>
            </div>
            {s.smtpPassEnc ? <Check name="clearPass" label="Remove the saved password" checked={false} /> : null}
            <Field label="From address" hint="The address emails come from. Your mail server must allow it.">
              <Input name="mailFrom" defaultValue={s.mailFrom} placeholder="timesheets@yourcompany.com.au" />
            </Field>
            <div className="flex flex-wrap items-center gap-2">
              <SubmitButton>Save</SubmitButton>
            </div>
          </ActionForm>
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface2 p-3.5">
            <span className="flex flex-[1_1_220px] flex-col gap-0.5">
              <span className="text-[13px] font-bold">{s.smtpHost ? `${s.smtpHost} : ${s.smtpPort}` : "No mail server yet"}</span>
              <span className={s.lastTestOk === false ? "text-xs font-bold text-danger" : "text-xs font-bold text-[#1a7f4b]"}>
                {s.lastTestAt ? (s.lastTestOk ? `Working · last test ${when(s.lastTestAt)}` : `Last test failed: ${s.lastTestNote ?? ""}`) : "Not tested yet"}
              </span>
            </span>
            <ActionButton variant="outline" size="sm" run={sendTestEmail}>
              Send Test to Me
            </ActionButton>
          </div>
        </Panel>

        {roles ? (
          <Panel title="Roles" action={<Link href="/admin/roles" className="text-[13px] font-bold text-muted-foreground hover:text-ink">Manage Roles</Link>}>
            <p className="text-[13px] leading-normal text-muted-foreground">
              Admin and Worker are built in.{" "}
              {roles.length
                ? "Your own roles pick which admin areas their people can see or manage."
                : "Make roles like Finance (payroll and claims), HR (leave) or Owners (workwear) that open part of the admin side to the people who need it."}
            </p>
            <div className="-mx-1 overflow-x-auto px-1">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-[11px] font-extrabold tracking-[0.06em] text-muted-foreground uppercase">
                    <th className="py-2 pr-3 font-extrabold">Role</th>
                    <th className="px-3 py-2 text-right font-extrabold">People</th>
                    <th className="hidden py-2 pl-3 font-extrabold sm:table-cell">Can see or manage</th>
                  </tr>
                </thead>
                <tbody>
                  <RoleRow name="Admin" note="Built in" people={admins} tone="bg-a1">
                    <span className="text-muted-foreground">Everything, including roles and making other admins</span>
                  </RoleRow>
                  {roles.map((r) => {
                    const perms = cleanPerms(r.perms)
                    const areas = AREAS.filter((a) => rank(perms, a.key))
                    return (
                      <RoleRow key={r.id} name={r.name} note={r.description} people={r._count.users} tone="bg-a2">
                        {areas.length ? (
                          <span className="flex flex-wrap gap-1">
                            {areas.map((a) => (
                              <span key={a.key} className="rounded-full bg-surface2 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap">
                                {a.label}
                                {a.levels.length > 1 ? <span className="font-semibold text-muted-foreground"> · {a.levels[rank(perms, a.key) - 1].label.replace(/^\+ /, "+")}</span> : null}
                              </span>
                            ))}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Nothing beyond a worker</span>
                        )}
                      </RoleRow>
                    )
                  })}
                  <RoleRow name="Worker" note="Built in" people={workers} tone="bg-a3">
                    <span className="text-muted-foreground">Only their own timesheets, leave, receipts and workwear</span>
                  </RoleRow>
                </tbody>
              </table>
            </div>
          </Panel>
        ) : null}

        <Panel title="Timesheet fields">
          <ActionForm action={saveFieldSettings}>
            <FieldsForm
              period={s.periodDays}
              anchor={s.periodAnchor ? fromDb(s.periodAnchor) : addDays(mondayOf(today()), 7)}
              otFortnight={s.otFortnightMin != null ? showHours(s.otFortnightMin).replace(/\.0$/, "") : ""}
              mode={s.entryMode}
              breaks={s.breaksEnabled}
              defaultBreakMin={s.defaultBreakMin}
              otDaily={s.otDailyMin != null ? showHours(s.otDailyMin).replace(/\.0$/, "") : ""}
              dayNotice={s.dayNoticeMin != null ? showHours(s.dayNoticeMin).replace(/\.0$/, "") : ""}
              otWeekly={s.otWeeklyMin != null ? showHours(s.otWeeklyMin).replace(/\.0$/, "") : ""}
              weekendAllOt={s.weekendAllOt}
              otSplit={s.otSplit}
              otTier1={showHours(s.otTier1Min).replace(/\.0$/, "")}
              sundayDouble={s.sundayDouble}
            />
            <SubmitButton>Save</SubmitButton>
          </ActionForm>
        </Panel>
        <LeavePanel s={s} />
        <HolidaysPanel s={s} />

        <ReceiptPanels s={s} />

        <Panel title="PDF layout" action={<Link href="/admin/layouts" className="text-[13px] font-bold text-muted-foreground hover:text-ink">Manage Layouts</Link>}>
          <p className="text-[13px] leading-normal text-muted-foreground">
            Timesheet PDFs use <b className="text-ink">{layout.row.name}</b>. Pick another, preview them, import your own or make one with an AI in PDF Layouts.
          </p>
        </Panel>

        <Panel title="When timesheets are due">
          <p className="text-[13px] leading-normal text-muted-foreground">
            Used for the calendar link everyone finds under Me: a &ldquo;Timesheet due&rdquo; event with an alert, which turns into &ldquo;Timesheet sent&rdquo; once it&apos;s sent. Admins also get
            who hasn&apos;t sent yet.
          </p>
          <ActionForm action={saveDueSettings}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr_1.4fr]">
              <Field label="Due by">
                <Pick name="dueOffsetDays" defaultValue={String(s.dueOffsetDays)} aria-label="Due by" options={DUE_DAYS.map((d) => ({ value: String(d.v), label: d.label }))} />
              </Field>
              <Field label="At">
                <TimePicker name="dueTime" defaultValue={pad(showTime(s.dueMinute))} aria-label="Due at" required />
              </Field>
              <Field label="Alert">
                <Pick name="remindMin" defaultValue={String(s.remindMin)} aria-label="Alert" options={REMIND.map((r) => ({ value: String(r.v), label: r.label }))} />
              </Field>
            </div>
            <SubmitButton>Save</SubmitButton>
          </ActionForm>
        </Panel>

        <Panel title="Backups">
          <p className="text-[13px] leading-normal text-muted-foreground">
            {b.enabled ? `Every night from ${b.hour}:00, the whole database is saved to ${b.dir} (the newest ${b.keep} are kept). Copy that folder off this server too.` : "Nightly backups are switched off (BACKUP_DISABLED)."}
          </p>
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface2 p-3.5">
            <span className={last && !last.ok ? "flex-[1_1_220px] text-xs font-bold text-danger" : "flex-[1_1_220px] text-xs font-bold"}>
              {last ? (last.ok ? `Last backup ${when(new Date(last.at))} · ${last.file}` : `Last backup failed: ${last.error}`) : "No backup yet"}
            </span>
            <ActionButton variant="outline" size="sm" run={backUpNow}>
              Back Up Now
            </ActionButton>
          </div>
        </Panel>
      </PageBody>
    </>
  )
}

/** A row of the Roles table: a dot in the role's colour, its name and line, how many switched-on people have it. */
function RoleRow({ name, note, people, tone, children }: { name: string; note?: string; people: number; tone: string; children: React.ReactNode }) {
  return (
    <tr className="border-b border-line last:border-b-0 align-top">
      <td className="py-2.5 pr-3">
        <span className="flex items-start gap-2">
          <span className={`mt-1.5 size-2.5 flex-none rounded-full ${tone}`} aria-hidden />
          <span className="flex flex-col">
            <span className="font-bold">{name}</span>
            {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
            {/* phones: what they can do goes under the name rather than in its own column */}
            <span className="mt-1.5 text-[13px] sm:hidden">{children}</span>
          </span>
        </span>
      </td>
      <td className="px-3 py-2.5 text-right font-bold tabular-nums">{people}</td>
      <td className="hidden py-2.5 pl-3 text-[13px] sm:table-cell">{children}</td>
    </tr>
  )
}

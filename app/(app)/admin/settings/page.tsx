import { Input } from "@/components/ui/input"
import { PageBody, PageHeader, Panel } from "@/components/shell/page-header"
import { Notice } from "@/components/auth-card"
import { requireAdmin } from "@/lib/dal"
import { showHours } from "@/lib/hours"
import { getSettings } from "@/lib/settings"
import { when } from "@/lib/email-html"
import { backUpNow, saveEmailSettings, saveFieldSettings, sendTestEmail } from "../actions"
import { backupSettings, backupStatus } from "@/lib/backup"
import { ActionButton, ActionForm, SubmitButton } from "../forms"
import { FieldsForm } from "./fields"

export const metadata = { title: "Settings · Clock'd" }

function Check({ name, label, checked }: { name: string; label: string; checked: boolean }) {
  return (
    <label className="flex items-center gap-2.5 text-[13px] font-semibold">
      <input type="checkbox" name={name} defaultChecked={checked} className="size-[18px] accent-primary" />
      {label}
    </label>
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
  await requireAdmin()
  const sp = await searchParams
  const s = await getSettings()
  const b = backupSettings()
  const last = await backupStatus()
  return (
    <>
      <PageHeader title="Settings" />
      <PageBody className="max-w-[760px]">
        {sp.welcome ? <Notice>Welcome! Set where timesheets go and your mail server first, then invite people from People.</Notice> : null}

        <Panel title="Where timesheets go">
          <ActionForm action={saveEmailSettings}>
            <Field label="Send to" hint="Payroll's address. Separate several with commas.">
              <Input name="sendTo" defaultValue={s.sendTo} placeholder="payroll@yourcompany.com.au" required />
            </Field>
            <Field label="CC (optional)">
              <Input name="cc" defaultValue={s.cc} placeholder="office@yourcompany.com.au" />
            </Field>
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

        <Panel title="Timesheet fields">
          <ActionForm action={saveFieldSettings}>
            <FieldsForm
              mode={s.entryMode}
              breaks={s.breaksEnabled}
              defaultBreakMin={s.defaultBreakMin}
              otDaily={s.otDailyMin != null ? showHours(s.otDailyMin).replace(/\.0$/, "") : ""}
              otWeekly={s.otWeeklyMin != null ? showHours(s.otWeeklyMin).replace(/\.0$/, "") : ""}
              weekendAllOt={s.weekendAllOt}
            />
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

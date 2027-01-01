import { cn } from "cn"
import { Hero, Tile } from "@/components/shell/hero"
import { Panel } from "@/components/shell/page-header"
import { Fragment } from "react"
import { dateShort, dayShort, hoursLabel, periodWord, showHours, showTime, type WeekResult } from "@/lib/hours"
import { addonLabel, addonsOf, daysWorked, endOf, leaveOf, paidOf, unpaidOf, periodNoun, rowsOf, weeksOf, type Sheet } from "@/lib/timesheets"
import { when } from "@/lib/email-html"

/** A timesheet laid out to read: the summary card, then a row per job per day (as in the email). */
export function SheetView({ sheet, t }: { sheet: Sheet; t: WeekResult }) {
  const word = periodWord(sheet.periodDays)
  const weeks = weeksOf(sheet, t)
  const split = weeks.length > 1
  const totals = sheet.mode === "TOTALS"
  const rows = rowsOf(sheet)
  const addons = addonsOf(sheet)
  const total = paidOf(sheet, t)
  const unpaid = unpaidOf(sheet)
  const leave = leaveOf(sheet) - unpaid
  return (
    <>
      <Hero
        eyebrow={`Timesheet · ${word} ending ${dateShort(endOf(sheet), true)}`}
        title={sheet.user.name}
        line={[sheet.sentAt ? `Sent ${when(sheet.sentAt)}` : "Not sent yet", sheet.amendedAt ? `amended ${when(sheet.amendedAt)}` : ""].filter(Boolean).join(" · ")}
      >
        <Tile tone="a1" label="Total hours" value={hoursLabel(total)} caption={[leave ? `Incl. ${showHours(leave)}h leave` : "", unpaid ? `Excl. ${showHours(unpaid)}h unpaid leave` : ""].filter(Boolean).join(" · ") || undefined} />
        <Tile tone="a2" label="Days worked" value={String(daysWorked(sheet))} />
        <Tile tone="a3" label="Overtime" value={hoursLabel(t.otMin)} caption={totals ? "As entered" : undefined} />
      </Hero>
      <Panel>
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[520px] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="w-16 py-2 pr-2 font-bold">Day</th>
                <th className="px-2 py-2 font-bold">Job / site</th>
                <th className="w-28 px-2 py-2 font-bold">{totals ? "Normal" : "Time"}</th>
                <th className="w-20 px-2 py-2 font-bold">{totals ? "Overtime" : "Break"}</th>
                <th className="w-14 py-2 pl-2 text-right font-bold">Hours</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((w) => (
                <Fragment key={w.n}>
                  {split ? (
                    <tr className="border-t-2 border-line">
                      <td colSpan={4} className="pt-3.5 pb-1 text-xs font-extrabold tracking-[0.06em] text-muted-foreground uppercase">
                        {w.label}
                      </td>
                      <td className="pt-3.5 pb-1 pl-2 text-right text-xs font-extrabold text-muted-foreground tabular-nums">{hoursLabel(w.totalMin)}</td>
                    </tr>
                  ) : null}
              {w.rows.map((r, i) => {
                const newDay = r.first
                return (
                  <tr key={i} className={cn(newDay && "border-t border-line")}>
                    <td className="py-2.5 pr-2 align-top font-extrabold whitespace-nowrap">{newDay ? dayShort(r.date) : ""}</td>
                    <td className="px-2 py-2.5 align-top">
                      <span className="block font-bold">{r.job}</span>
                      {r.note ? <span className="block text-xs text-muted-foreground">{r.note}</span> : null}
                    </td>
                    <td className="px-2 py-2.5 align-top whitespace-nowrap tabular-nums">{r.leave ? (r.unpaid ? "Unpaid" : "Leave") : r.holiday && !totals ? "Holiday" : totals ? showHours(r.normalMin ?? 0) : `${showTime(r.start)} – ${showTime(r.finish)}`}</td>
                    <td className="px-2 py-2.5 align-top text-muted-foreground tabular-nums">
                      {totals ? (r.otMin ? showHours(r.otMin) : "–") : r.breakMin != null ? (r.breakMin ? `${r.breakMin}m` : "–") : ""}
                    </td>
                    <td className="py-2.5 pl-2 text-right align-top font-extrabold tabular-nums">{showHours(r.hoursMin)}</td>
                  </tr>
                )
              })}
                </Fragment>
              ))}
              {!rows.length ? (
                <tr className="border-t border-line">
                  <td colSpan={5} className="py-3 text-muted-foreground">
                    No hours this {word}.
                  </td>
                </tr>
              ) : null}
              <tr className="border-t-2 border-ink">
                <td colSpan={4} className="pt-3 pr-2 font-extrabold">
                  {periodNoun(sheet.periodDays)} total {t.otMin ? <span className="font-semibold text-muted-foreground">incl. {showHours(t.otMin)}h overtime</span> : null}
                </td>
                <td className="pt-3 pl-2 text-right text-base font-extrabold tabular-nums">{hoursLabel(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {/* phones: a card per day instead of the table */}
        <ul className="flex flex-col sm:hidden">
          {weeks.map((w) => (
            <Fragment key={w.n}>
              {split ? (
                <li className="flex justify-between border-t-2 border-line pt-3 pb-1 text-xs font-extrabold tracking-[0.06em] text-muted-foreground uppercase first:border-t-0 first:pt-0">
                  <span>{w.label}</span>
                  <span className="tabular-nums">{hoursLabel(w.totalMin)}</span>
                </li>
              ) : null}
          {w.rows.map((r, i) => (
            <li key={i} className={cn("flex gap-3 py-2.5", r.first && "border-t border-line first:border-t-0")}>
              <span className="w-14 flex-none text-[13px] font-extrabold">{r.first ? dayShort(r.date) : ""}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-bold">{r.job}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {r.leave
                    ? r.unpaid ? "Unpaid leave · not in the total" : "Leave"
                    : r.holiday
                    ? "Public holiday · normal hours"
                    : totals
                    ? `${showHours(r.normalMin ?? 0)} normal${r.otMin ? ` · ${showHours(r.otMin)} overtime` : ""}`
                    : `${showTime(r.start)} – ${showTime(r.finish)}${r.breakMin ? ` · ${r.breakMin} min break` : ""}`}
                </span>
                {r.note ? <span className="text-xs text-muted-foreground">{r.note}</span> : null}
              </span>
              <span className="text-sm font-extrabold tabular-nums">{showHours(r.hoursMin)}</span>
            </li>
          ))}
            </Fragment>
          ))}
          <li className="flex justify-between border-t-2 border-ink pt-3 font-extrabold">
            <span>
              {periodNoun(sheet.periodDays)} total {t.otMin ? <span className="font-semibold text-muted-foreground">incl. {showHours(t.otMin)}h OT</span> : null}
            </span>
            <span className="text-base tabular-nums">{hoursLabel(total)}</span>
          </li>
        </ul>
        {addons.length ? (
          <p className="text-sm">
            <span className="font-bold">Add-ons: </span>
            {addons.map((a) => `${addonLabel(a.addon)} (${dayShort(a.date)})`).join(", ")}
          </p>
        ) : null}
      </Panel>
    </>
  )
}

export async function HistoryList({ items }: { items: { id: string; kind: string; summary: string; createdAt: Date }[] }) {
  const dot = (k: string) => (k === "sent" ? "bg-primary" : k === "edited" ? "bg-a2" : k === "sent_back" || k === "email_failed" ? "bg-danger" : "bg-a1")
  return (
    <Panel title="History">
      {items.length ? (
        <ul className="flex flex-col">
          {items.map((h) => (
            <li key={h.id} className="flex gap-3 border-t border-line py-2.5 first:border-t-0">
              <span className={cn("mt-1.5 size-2.5 flex-none rounded-full", dot(h.kind))} />
              <span className="flex flex-col gap-0.5">
                <span className="text-[13px] font-bold">{h.summary}</span>
                <span className="text-xs text-muted-foreground">{when(h.createdAt)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing yet.</p>
      )}
    </Panel>
  )
}

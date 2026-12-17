import { CreditCard, Eye, EyeOff, Trash2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Panel } from "@/components/shell/page-header"
import { db } from "@/lib/db"
import type { SettingsRow } from "@/lib/settings"
import { showMoney } from "@/lib/money"
import { ActionForm, RowMenu, SubmitButton } from "../forms"
import { addCard, deleteCard, saveReceiptSettings, setCardHidden } from "../claims/actions"
import { Pick } from "@/components/ui/pick"
import { Recipients } from "@/components/ui/recipients"

const label = "flex min-w-0 flex-col gap-1.5 text-xs font-bold"
const check = "flex items-start gap-2.5 text-[13px] font-semibold"

/** Settings › Receipts and Business cards. */
export async function ReceiptPanels({ s }: { s: SettingsRow }) {
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  const [cards, people, spend] = await Promise.all([
    db.businessCard.findMany({ include: { holder: { select: { name: true } } }, orderBy: [{ hidden: "asc" }, { createdAt: "asc" }] }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.receipt.groupBy({ by: ["cardId"], where: { paidWith: "BUSINESS_CARD", date: { gte: monthStart }, claim: { status: { in: ["SENT", "PAID"] } } }, _sum: { totalCents: true } }),
  ])
  const spent = new Map(spend.map((x) => [x.cardId, x._sum.totalCents ?? 0]))
  // cards grouped by who holds them: Shared first, then people A–Z
  const byOwner = new Map<string, typeof cards>()
  for (const c of [...cards].sort((a, b) => (a.holder ? 1 : 0) - (b.holder ? 1 : 0) || (a.holder?.name ?? "").localeCompare(b.holder?.name ?? ""))) {
    const k = c.holder?.name ?? "Shared"
    byOwner.set(k, [...(byOwner.get(k) ?? []), c])
  }
  const groups = [...byOwner.entries()]
  return (
    <>
      <Panel title="Receipts">
        <ActionForm action={saveReceiptSettings}>
          <label className={check}>
            <input type="checkbox" name="receiptsOn" defaultChecked={s.receiptsOn} className="mt-0.5 size-[18px] accent-primary" />
            <span className="flex flex-col gap-0.5">
              Turn on receipts and expense claims
              <span className="text-xs font-medium text-muted-foreground">Adds a Receipts tab. Admins find All Timesheets and All Claims under More on phones.</span>
            </span>
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className={label}>
              Send claims to
              <Recipients name="claimsTo" label="Send claims to" defaultValue={s.claimsTo} placeholder={s.sendTo ? "Same as timesheets" : "accounts@yourcompany.com.au"} />
              <span className="font-medium text-muted-foreground">Add as many as you like. Blank: the timesheet addresses.</span>
            </div>
            <div className={label}>
              CC (optional)
              <Recipients name="claimsCc" label="CC claims to" defaultValue={s.claimsCc} />
            </div>
            <label className={label}>
              Attach receipts up to (MB)
              <Input name="attachLimitMb" inputMode="numeric" defaultValue={s.attachLimitMb} />
              <span className="font-medium text-muted-foreground">Bigger claims send the summary and a link instead.</span>
            </label>
            <label className={label}>
              Claim links work for (days)
              <Input name="linkDays" inputMode="numeric" defaultValue={s.linkDays} />
              <span className="font-medium text-muted-foreground">The link opens on this server, so it must be reachable for whoever gets the email.</span>
            </label>
          </div>
          <label className={check}>
            <input type="checkbox" name="readReceipts" defaultChecked={s.readReceipts} className="mt-0.5 size-[18px] accent-primary" />
            <span className="flex flex-col gap-0.5">
              Fill in details from the photo
              <span className="text-xs font-medium text-muted-foreground">Read on this server; nothing leaves it. People check what it read before saving.</span>
            </span>
          </label>
          <label className={label}>
            Categories, one per line
            <textarea
              name="categories"
              rows={5}
              defaultValue={s.receiptCategories.join("\n")}
              className="min-w-0 rounded-md border border-line bg-surface2 px-3.5 py-2.5 text-base font-medium outline-none focus-visible:border-sel focus-visible:ring-2 focus-visible:ring-sel-soft"
            />
          </label>
          <SubmitButton>Save</SubmitButton>
        </ActionForm>
      </Panel>

      <Panel title="Business cards">
        <p className="text-[13px] leading-normal text-muted-foreground">
          Optional. Listed cards show when someone picks Business Card, so you can see which card paid. A card held by one person only shows for them. Only the last 4 digits are kept.
        </p>
        {groups.map(([owner, list]) => (
          <div key={owner} className="flex flex-col">
            <span className="pt-1 text-[11px] font-extrabold tracking-[0.06em] text-muted-foreground uppercase">{owner}</span>
            <ul className="flex flex-col">
              {list.map((c) => (
                <li key={c.id} className={`flex items-center gap-3 border-t border-line py-3 first:border-t-0 ${c.hidden ? "opacity-60" : ""}`}>
                  <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-a2 text-on-a">
                    <CreditCard className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-bold">
                      {c.name} {c.last4}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {showMoney(spent.get(c.id) ?? 0)} this month{c.hidden ? " · hidden" : ""}
                    </span>
                  </span>
                  <RowMenu
                    label={`Options for ${c.name}`}
                    items={[
                      { label: c.hidden ? "Show Again" : "Hide", icon: c.hidden ? <Eye /> : <EyeOff />, run: setCardHidden.bind(null, c.id, !c.hidden) },
                      { label: "Delete", icon: <Trash2 />, run: deleteCard.bind(null, c.id), danger: true, confirm: `Delete ${c.name}?` },
                    ]}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
        <ActionForm action={addCard}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr_2fr]">
            <label className={label}>
              Name
              <Input name="name" placeholder="e.g. Fuel Card" />
            </label>
            <label className={label}>
              Last 4 digits
              <Input name="last4" inputMode="numeric" maxLength={4} placeholder="4417" />
            </label>
            <label className={label}>
              Held by
              <Pick name="holderId" defaultValue="" aria-label="Held by" options={[{ value: "", label: "Shared (anyone)" }, ...people.map((p) => ({ value: p.id, label: p.name }))]} />
            </label>
          </div>
          <SubmitButton variant="outline">Add Card</SubmitButton>
        </ActionForm>
      </Panel>
    </>
  )
}

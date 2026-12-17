import "server-only"
import { peopleWho } from "@/lib/access"
import { db } from "@/lib/db"
import { appUrl } from "@/lib/mail"
import { firstName, sendNotice } from "@/lib/notify"
import { getSettings } from "@/lib/settings"
import { SIZE_FIELDS, requestLine, sizeLabel, sizesOf } from "@/lib/workwear"

// Workwear emails, from their templates (Settings › Email Templates). Best effort: a request or a status change still
// happens when email isn't set up or fails.

async function full(id: string) {
  return db.workwearRequest.findUnique({ where: { id }, include: { user: { select: { id: true, name: true, email: true, sizes: true } }, decidedBy: { select: { name: true } } } })
}
type Full = NonNullable<Awaited<ReturnType<typeof full>>>

const values = (r: Full) => ({ name: r.user.name, firstName: firstName(r.user.name), request: requestLine(r), item: r.item, size: r.size, qty: String(r.qty) })

/** "Shirt L · Pants waist 87 cm, Long · Boot 10 AU/UK": the sizes they've saved, for the admins' email. */
function sizesLine(raw: unknown) {
  const s = sizesOf(raw)
  const one = (k: string) => (s[k] ? sizeLabel(k, s[k]) : "")
  const parts = SIZE_FIELDS.filter((f) => f.key !== "leg" && s[f.key]).map((f) => {
    const word = f.hint.replace(/ size$/, "") // Shirt, Jacket, Pants waist, Boot …
    return `${word} ${one(f.key)}${f.key === "pants" && s.leg ? `, ${s.leg}` : ""}`
  })
  return parts.join(" · ")
}

/** A new request: everyone who approves workwear hears about it (admins and roles with Workwear › Approve), except the person who asked. */
export async function tellAdminsWorkwear(requestId: string) {
  const r = await full(requestId)
  if (!r) return
  const [s, admins] = await Promise.all([getSettings(), peopleWho("workwear", "manage", r.user.id)])
  if (!admins.length) return
  await sendNotice(
    s,
    "workwearRequest",
    { to: admins.map((a) => a.email), replyTo: `${r.user.name} <${r.user.email}>` },
    { ...values(r), note: r.note, sizes: sizesLine(r.user.sizes) },
    { href: `${appUrl()}/admin/workwear` }
  ).catch((e) => console.warn("Workwear request email not sent:", e instanceof Error ? e.message : e))
}

const KEY = { ORDERED: "workwearOrdered", GIVEN: "workwearGiven", DECLINED: "workwearDeclined" } as const

/** The person hears when their request is ordered, handed over or declined. */
export async function tellPersonWorkwear(requestId: string) {
  const r = await full(requestId)
  if (!r || !(r.status in KEY)) return
  const s = await getSettings()
  await sendNotice(
    s,
    KEY[r.status as keyof typeof KEY],
    { to: r.user.email },
    { ...values(r), admin: r.decidedBy?.name || "an admin", note: r.decisionNote },
    { href: `${appUrl()}/workwear` }
  ).catch((e) => console.warn("Workwear email not sent:", e instanceof Error ? e.message : e))
}

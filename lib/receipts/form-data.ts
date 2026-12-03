import "server-only"
import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import { getSettings } from "@/lib/settings"
import { jobLabelOf } from "@/lib/names"
import { today } from "@/lib/hours"

/** Receipts pages 404 while receipts are switched off. */
export async function receiptsSettings() {
  const s = await getSettings()
  if (!s.receiptsOn) notFound()
  return s
}

/** What the receipt form offers this person: categories, their business cards and shared ones, and the job list. */
export async function formOptions(userId: string, keepCardId?: string | null) {
  const s = await receiptsSettings()
  const [cards, jobs] = await Promise.all([
    db.businessCard.findMany({
      where: { OR: [{ hidden: false, OR: [{ holderId: null }, { holderId: userId }] }, ...(keepCardId ? [{ id: keepCardId }] : [])] },
      include: { holder: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.job.findMany({ where: { archivedAt: null }, orderBy: [{ code: "asc" }, { name: "asc" }], select: { code: true, name: true } }),
  ])
  return {
    reading: s.readReceipts,
    categories: s.receiptCategories,
    cards: cards.map((c) => ({ id: c.id, name: c.name, last4: c.last4, holder: c.holder ? `Held by ${c.holder.name}` : "Shared" })),
    jobs: jobs.map(jobLabelOf),
  }
}

export const blankReceipt = () => ({ store: "", date: today(), total: "", gst: "", abn: "", category: "", paidWith: "PERSONAL_CARD", cardId: "", job: "", note: "" })

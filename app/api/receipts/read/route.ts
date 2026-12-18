import { apiUser } from "@/lib/admin-api"
import { db } from "@/lib/db"
import { getSettings } from "@/lib/settings"
import { keepUpload, readReceiptFile } from "@/lib/receipts/files"
import { readReceipt } from "@/lib/receipts/ocr"
import { plainMoney } from "@/lib/money"

/**
 * A receipt photo or PDF: kept for a day until it's saved, and read (when Settings says to).
 * Returns the upload's id, what was read (as form values) and which fields those are.
 */
export async function POST(req: Request) {
  const me = await apiUser()
  if (!me) return Response.json({ error: "Sign in first" }, { status: 401 })
  const s = await getSettings()
  if (!s.receiptsOn) return Response.json({ error: "Receipts are switched off." }, { status: 403 })
  const form = await req.formData().catch(() => null)
  const file = form?.get("file")
  if (!(file instanceof File) || !file.size) return Response.json({ error: "Choose a photo or PDF." }, { status: 400 })
  try {
    const original = Buffer.from(await file.arrayBuffer())
    const up = await keepUpload(original)
    const values: Record<string, string> = {}
    let cardId: string | null = null
    if (s.readReceipts) {
      // read the photo as taken (the kept copy is shrunk and squeezed, which reads worse); an iPhone HEIC photo
      // can't be opened as it is, so that one (or anything else the original won't read from) uses the kept copy
      let { fields } = await readReceipt(original, up.mime)
      if (!Object.keys(fields).length && up.mime !== "application/pdf") ({ fields } = await readReceipt(await readReceiptFile(up.file), up.mime))
      if (fields.store) values.store = fields.store
      if (fields.date) values.date = fields.date
      if (fields.totalCents) values.total = plainMoney(fields.totalCents)
      if (fields.gstCents !== undefined) values.gst = plainMoney(fields.gstCents)
      if (fields.abn) values.abn = fields.abn
      // a card number ending that matches one of their business cards: probably paid with it
      if (fields.last4) {
        const card = await db.businessCard.findFirst({ where: { last4: fields.last4, hidden: false, OR: [{ holderId: null }, { holderId: me.id }] }, select: { id: true } })
        if (card) cardId = card.id
      }
    }
    return Response.json({ upload: { id: up.id, mime: up.mime, size: up.size }, values, read: Object.keys(values), cardId })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Couldn't take that file." }, { status: 400 })
  }
}

import "server-only"
import path from "node:path"
import sharp from "sharp"
import { createWorker, type Worker } from "tesseract.js"
import { extractText, getDocumentProxy } from "unpdf"
import { readReceiptText, type ReadResult } from "@/lib/receipts/read"

// Reading receipts on this server: a PDF's own text when it has some, otherwise Tesseract on the photo.
// Nothing is sent anywhere. One Tesseract worker, started on first use, reads one receipt at a time.

const LANG = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "node_modules/@tesseract.js-data/eng/4.0.0_best_int")
let worker: Promise<Worker> | null = null
let queue: Promise<unknown> = Promise.resolve()

function getWorker() {
  worker ??= createWorker("eng", 1, { langPath: LANG, gzip: true, cachePath: path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR ?? "./data", "receipts", ".ocr") }).catch((e) => {
    worker = null
    throw e
  })
  return worker
}

async function ocr(image: Buffer) {
  // greyscale, stretched contrast and a sensible size read best for thermal receipts
  const prepped = await sharp(image).greyscale().normalise().resize({ width: 1600, withoutEnlargement: false }).png().toBuffer()
  const w = await getWorker()
  const run = queue.then(() => w.recognize(prepped))
  queue = run.catch(() => {})
  const { data } = await run
  return data.text
}

/** Reads what it can from a receipt file. Never throws: a receipt it can't read just isn't filled in. */
export async function readReceipt(buf: Buffer, mime: string): Promise<{ fields: ReadResult; text: string }> {
  try {
    let text = ""
    if (mime === "application/pdf") {
      const pdf = await getDocumentProxy(new Uint8Array(buf))
      const r = await extractText(pdf, { mergePages: true })
      text = Array.isArray(r.text) ? r.text.join("\n") : r.text
    } else {
      text = await ocr(buf)
    }
    return { fields: readReceiptText(text), text }
  } catch (e) {
    console.warn("Couldn't read a receipt:", e instanceof Error ? e.message : e)
    return { fields: {}, text: "" }
  }
}

import "server-only"
import path from "node:path"
import sharp from "sharp"
import { createWorker, type Worker } from "tesseract.js"
import { extractText, getDocumentProxy } from "unpdf"
import { readReceiptText, type ReadResult } from "@/lib/receipts/read"

// Reading receipts on this server: a PDF's own text when it has some, otherwise Tesseract on the photo.
// Nothing is sent anywhere. One Tesseract worker, started on first use, reads one receipt at a time.

const LANG = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "node_modules/@tesseract.js-data/eng/4.0.0_best_int")
/** A receipt that takes longer than this to read is saved unread, so the upload always answers. */
const READ_TIMEOUT_MS = 45_000
let worker: Promise<Worker> | null = null
let queue: Promise<unknown> = Promise.resolve()

function getWorker() {
  worker ??= createWorker("eng", 1, {
    langPath: LANG,
    gzip: true,
    cachePath: path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR ?? "./data", "receipts", ".ocr"),
    // a worker that breaks is thrown away; the next receipt starts a fresh one
    errorHandler: (e: unknown) => {
      console.warn("Receipt reader stopped:", e instanceof Error ? e.message : e)
      reset()
    },
  }).catch((e) => {
    worker = null
    throw e
  })
  return worker
}

/** Throws the worker away (stopping it if it started), so the next read starts afresh. */
function reset() {
  const w = worker
  worker = null
  queue = Promise.resolve()
  w?.then((x) => x.terminate()).catch(() => {})
}

/** Rejects if `p` takes longer than `ms`. */
function within<T>(p: Promise<T>, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined
  return Promise.race([p, new Promise<never>((_, no) => (t = setTimeout(() => no(new Error(`took longer than ${ms / 1000}s`)), ms)))]).finally(() => clearTimeout(t))
}

async function ocr(image: Buffer) {
  // greyscale, stretched contrast and a sensible size read best for thermal receipts
  const prepped = await sharp(image).rotate().greyscale().normalise().resize({ width: 1600, withoutEnlargement: false }).png().toBuffer()
  // one at a time; starting the worker counts towards the time limit too
  const run = queue.then(() => within(getWorker().then((w) => w.recognize(prepped)), READ_TIMEOUT_MS))
  queue = run.catch(() => {})
  try {
    const { data } = await run
    return data.text
  } catch (e) {
    reset() // stuck or broken: start clean next time
    throw e
  }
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

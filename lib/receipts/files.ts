import "server-only"
import { randomBytes } from "node:crypto"
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"
import heicConvert from "heic-convert"

// Receipt files live on disk, not in the database:
//   DATA_DIR/receipts/tmp/<id>.<ext>          uploaded and read, not saved yet (cleared after a day)
//   DATA_DIR/receipts/<claimId>/<id>.<ext>    saved receipts
// Photos are turned upright, shrunk to 2000px and saved as JPEG, so phone photos end up around 200–500 KB.
// iPhone HEIC photos are turned into JPEG first (sharp can't open them: its HEIF support has no HEVC).

export const RECEIPTS_ROOT = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR ?? "./data", "receipts")
export const MAX_UPLOAD = 25 * 1024 * 1024

export type Upload = { id: string; file: string; mime: string; size: number; ext: string }

const kindOf = (buf: Buffer): "jpeg" | "png" | "webp" | "heic" | "pdf" | null => {
  if (buf.subarray(0, 4).toString("latin1") === "%PDF") return "pdf"
  if (buf[0] === 0xff && buf[1] === 0xd8) return "jpeg"
  if (buf.subarray(1, 4).toString("latin1") === "PNG") return "png"
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "webp"
  if (buf.subarray(4, 8).toString("latin1") === "ftyp" && /heic|heix|mif1|hevc/.test(buf.subarray(8, 12).toString("latin1"))) return "heic"
  return null
}

/** Checks, shrinks and keeps an upload in tmp/. Throws a plain-words Error for files it can't take. */
export async function keepUpload(buf: Buffer): Promise<Upload> {
  if (buf.length > MAX_UPLOAD) throw new Error("That file is over 25 MB. Try a photo instead, or a smaller PDF.")
  const kind = kindOf(buf)
  if (!kind) throw new Error("That isn't a photo or a PDF. Use JPEG, PNG, WebP, HEIC or PDF.")
  let out = buf
  let mime = "application/pdf"
  let ext = "pdf"
  if (kind !== "pdf") {
    try {
      const src = kind === "heic" ? Buffer.from(await heicConvert({ buffer: new Uint8Array(buf), format: "JPEG", quality: 0.92 })) : buf
      out = await sharp(src).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer()
    } catch {
      throw new Error(
        kind === "heic" ? "Couldn't open that iPhone photo. Try taking it again, or take a screenshot of it." : "Couldn't open that photo. Try taking it again."
      )
    }
    mime = "image/jpeg"
    ext = "jpg"
  }
  const id = randomBytes(12).toString("base64url")
  const file = path.join(/*turbopackIgnore: true*/ "tmp", `${id}.${ext}`)
  await mkdir(path.join(/*turbopackIgnore: true*/ RECEIPTS_ROOT, "tmp"), { recursive: true })
  await writeFile(path.join(/*turbopackIgnore: true*/ RECEIPTS_ROOT, file), out)
  clearOldUploads().catch(() => {})
  return { id, file, mime, size: out.length, ext }
}

/** The tmp upload with this id, if it's still there. */
export async function findUpload(id: string): Promise<Upload | null> {
  if (!/^[\w-]{10,40}$/.test(id)) return null
  for (const ext of ["jpg", "pdf"]) {
    const file = path.join(/*turbopackIgnore: true*/ "tmp", `${id}.${ext}`)
    const st = await stat(path.join(/*turbopackIgnore: true*/ RECEIPTS_ROOT, file)).catch(() => null)
    if (st) return { id, file, ext, size: st.size, mime: ext === "pdf" ? "application/pdf" : "image/jpeg" }
  }
  return null
}

/** Moves an upload into its claim's folder; returns the stored path. */
export async function settleUpload(u: Upload, claimId: string, receiptId: string) {
  const file = path.join(/*turbopackIgnore: true*/ claimId, `${receiptId}.${u.ext}`)
  await mkdir(path.join(/*turbopackIgnore: true*/ RECEIPTS_ROOT, claimId), { recursive: true })
  await rename(path.join(/*turbopackIgnore: true*/ RECEIPTS_ROOT, u.file), path.join(/*turbopackIgnore: true*/ RECEIPTS_ROOT, file))
  return file
}

function safe(file: string) {
  const p = path.resolve(/*turbopackIgnore: true*/ RECEIPTS_ROOT, file)
  if (!p.startsWith(RECEIPTS_ROOT + path.sep)) throw new Error("Bad receipt path")
  return p
}

export const receiptPath = (file: string) => safe(file)
export const readReceiptFile = (file: string) => readFile(safe(file))
export const removeReceiptFile = (file: string) => rm(safe(file), { force: true })

/** A small JPEG of a photo receipt, for lists. */
export async function thumbOf(file: string, width = 240) {
  return sharp(await readReceiptFile(file)).resize({ width, height: Math.round(width * 1.4), fit: "cover", position: "top" }).jpeg({ quality: 70 }).toBuffer()
}

async function clearOldUploads() {
  const { readdir } = await import("node:fs/promises")
  const dir = path.join(/*turbopackIgnore: true*/ RECEIPTS_ROOT, "tmp")
  const day = Date.now() - 24 * 3600_000
  for (const f of await readdir(dir)) {
    const st = await stat(path.join(/*turbopackIgnore: true*/ dir, f)).catch(() => null)
    if (st && st.mtimeMs < day) await rm(path.join(/*turbopackIgnore: true*/ dir, f), { force: true })
  }
}

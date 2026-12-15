import "server-only"
import sharp from "sharp"
import heicConvert from "heic-convert"

export const MAX_PHOTO = 25 * 1024 * 1024

/** An item's photo, turned upright and shrunk to 1200px JPEG (about 100–200 KB). Throws a plain-words Error. */
export async function itemPhoto(buf: Buffer): Promise<Buffer> {
  if (buf.length > MAX_PHOTO) throw new Error("That photo is over 25 MB.")
  const heic = buf.subarray(4, 8).toString("latin1") === "ftyp" && /heic|heix|mif1|hevc/.test(buf.subarray(8, 12).toString("latin1"))
  try {
    const src = heic ? Buffer.from(await heicConvert({ buffer: new Uint8Array(buf), format: "JPEG", quality: 0.92 })) : buf
    return await sharp(src)
      .rotate()
      .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }) // see-through PNGs get a white background, as product photos have
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer()
  } catch {
    throw new Error("Couldn't open that photo. Use a JPEG, PNG, WebP or iPhone photo.")
  }
}

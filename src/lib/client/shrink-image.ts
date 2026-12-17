'use client'

/* Shrinks a picture in the browser before it is uploaded: at most 1600 px on the long side, saved as
   WebP (or JPEG where the browser can't write WebP). A 4 MB phone photo usually ends up 80–250 KB.
   Photos are turned upright using their camera orientation. */

const MAX_SIDE = 1600
/** Matches the server's limit (MAX_IMAGE_BYTES in server/images.ts), with a little margin. */
export const UPLOAD_LIMIT = 740_000

export class ShrinkError extends Error {}

export interface Shrunk {
  blob: Blob
  w: number
  h: number
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

export async function shrinkImage(file: File): Promise<Shrunk> {
  if (!file.type.startsWith('image/')) throw new ShrinkError('Choose a picture file.')
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new ShrinkError('This picture can’t be opened here. Save it as JPEG or PNG and try again.')
  }

  try {
    // Try the full size first, then smaller and plainer until it fits.
    for (const [side, quality] of [
      [MAX_SIDE, 0.82],
      [MAX_SIDE, 0.7],
      [1200, 0.7],
      [900, 0.65],
    ] as const) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
      const w = Math.max(1, Math.round(bitmap.width * scale))
      const h = Math.max(1, Math.round(bitmap.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new ShrinkError('This browser can’t prepare pictures. Try another browser.')
      // White under transparent parts, so diagrams stay readable if saved as JPEG.
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, w, h)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, w, h)

      let blob = await toBlob(canvas, 'image/webp', quality)
      // Browsers that can't write WebP hand back PNG instead; JPEG is far smaller for photos.
      if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', quality + 0.05)
      if (blob && blob.size <= UPLOAD_LIMIT) return { blob, w, h }
    }
    throw new ShrinkError('That picture is too detailed to shrink enough. Try cropping it first.')
  } finally {
    bitmap.close()
  }
}

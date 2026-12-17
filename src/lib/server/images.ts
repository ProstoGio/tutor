import 'server-only'
import { randomBytes } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { IMAGE_ID } from '../schema'
import { db } from './firebase'

/* Pictures under quiz questions.

   questionImages/{id}   { data: bytes, type, w, h, bytes, uploadedBy, uploadedAt }

   The browser shrinks a photo to WebP or JPEG (at most 1600 px, usually 50–250 KB) before it is
   sent, so a picture fits comfortably in one Firestore document (limit 1 MiB) and needs no other
   storage service. Images never change once saved: a quiz version that used one keeps showing it,
   so past attempts look the same as when they were taken. Moving to Cloud Storage later only
   changes this file and the route that serves them. */

export class ImageError extends Error {}

/** Leaves room under Firestore's 1 MiB document limit for the other fields. */
export const MAX_IMAGE_BYTES = 750_000

export type ImageType = 'image/webp' | 'image/jpeg' | 'image/png'

/** Decides the type from the file's own first bytes, never from its name or what the browser says. */
export function sniffImage(b: Uint8Array): ImageType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'image/png'
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to))
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  return null
}

const dim = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 4096 ? v : null)

/** Saves an uploaded picture and returns its id. Admin-only: callers check requireAdmin() first. */
export async function saveImage(bytes: Uint8Array, w: unknown, h: unknown, actor: string): Promise<{ id: string; w: number; h: number }> {
  if (!bytes.length) throw new ImageError('That file is empty.')
  if (bytes.length > MAX_IMAGE_BYTES) throw new ImageError('That picture is too large even after shrinking. Try a smaller one.')
  const type = sniffImage(bytes)
  if (!type) throw new ImageError('Use a JPEG, PNG or WebP picture.')
  const width = dim(w)
  const height = dim(h)
  if (!width || !height) throw new ImageError('That picture couldn’t be read. Try another one.')

  const id = `img_${randomBytes(18).toString('base64url')}`
  await db()
    .doc(`questionImages/${id}`)
    .create({ data: Buffer.from(bytes), type, w: width, h: height, bytes: bytes.length, uploadedBy: actor, uploadedAt: FieldValue.serverTimestamp() })
  return { id, w: width, h: height }
}

export async function readImage(id: string): Promise<{ data: Buffer; type: ImageType } | null> {
  if (!IMAGE_ID.test(id)) return null
  const d = (await db().doc(`questionImages/${id}`).get()).data()
  if (!d || !Buffer.isBuffer(d.data)) return null
  const type = sniffImage(d.data)
  return type ? { data: d.data, type } : null
}

/** Ids among these that have no saved picture (checked before publishing). */
export async function missingImages(ids: string[]): Promise<string[]> {
  const unique = [...new Set(ids)]
  if (!unique.length) return []
  const snaps = await db().getAll(...unique.map((id) => db().doc(`questionImages/${id}`)), { fieldMask: ['type'] })
  return unique.filter((_, i) => !snaps[i].exists)
}

/* ---------- cleanup: a picture lives exactly as long as a quiz uses it ---------- */

const imageIdsIn = (questions: unknown): string[] =>
  Array.isArray(questions)
    ? questions.flatMap((q) => {
        const id = (q as { image?: { id?: unknown } } | null)?.image?.id
        return typeof id === 'string' && IMAGE_ID.test(id) ? [id] : []
      })
    : []

/** Every picture a quiz still uses: in its working draft or in any version students have seen. */
export async function quizImageIds(quizId: string): Promise<Set<string>> {
  const ref = db().doc(`quizzes/${quizId}`)
  const [draft, versions] = await Promise.all([ref.collection('private').doc('draft').get(), ref.collection('versions').get()])
  return new Set([...imageIdsIn(draft.data()?.quiz?.questions), ...versions.docs.flatMap((v) => imageIdsIn(v.data().questions))])
}

/** The pictures in a quiz's saved draft right now (read before saving a new draft). */
export async function draftImageIds(quizId: string): Promise<string[]> {
  return imageIdsIn((await db().doc(`quizzes/${quizId}/private/draft`).get()).data()?.quiz?.questions)
}

export async function deleteImages(ids: Iterable<string>): Promise<number> {
  const list = [...new Set(ids)].filter((id) => IMAGE_ID.test(id))
  for (let i = 0; i < list.length; i += 400) {
    const batch = db().batch()
    for (const id of list.slice(i, i + 400)) batch.delete(db().doc(`questionImages/${id}`))
    await batch.commit()
  }
  return list.length
}

/** After a save: pictures that were in the old draft, aren't in the new one and were never in a
 *  published version are deleted now. (Published ones stay: past attempts still show them.) */
export async function pruneQuizImages(quizId: string, before: string[]): Promise<number> {
  if (!before.length) return 0
  const used = await quizImageIds(quizId)
  return deleteImages(before.filter((id) => !used.has(id)))
}

/** Daily: deletes pictures no quiz uses any more, such as one uploaded and then removed before the
 *  quiz was ever saved, or left behind by a closed tab. Recent uploads are kept, since they may
 *  belong to a quiz someone is still writing. */
export async function sweepImages(now = Date.now(), keepMs = 24 * 3600_000): Promise<{ checked: number; deleted: number }> {
  const quizzes = await db().collection('quizzes').get()
  const used = new Set<string>()
  for (const q of quizzes.docs) for (const id of await quizImageIds(q.id)) used.add(id)

  const images = await db().collection('questionImages').select('uploadedAt').get()
  const stale = images.docs.filter((d) => {
    const at = d.data().uploadedAt
    const ms = at && typeof at.toMillis === 'function' ? at.toMillis() : 0
    return !used.has(d.id) && now - ms > keepMs
  })
  return { checked: images.docs.length, deleted: await deleteImages(stale.map((d) => d.id)) }
}

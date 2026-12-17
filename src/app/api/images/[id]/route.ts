import { readImage } from '@/lib/server/images'
import { logError } from '@/lib/server/http'
import { getSession } from '@/lib/server/session'

/* GET /api/images/{id}: a question's picture, for signed-in users only. Ids are long and random,
   and a student only ever learns the ids of questions they were given. A picture never changes
   once saved, so the browser may keep it for a year (privately: never in shared caches). */

const plain = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return plain(401)
  try {
    const image = await readImage((await params).id)
    if (!image) return plain(404)
    return new Response(new Uint8Array(image.data), {
      headers: {
        'Content-Type': image.type,
        'Content-Length': String(image.data.length),
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    })
  } catch (error) {
    logError('image: read', error)
    return plain(500)
  }
}

import { z } from 'zod'
import { firebaseConfigured } from '@/lib/server/firebase'
import { json, logError, sameOrigin } from '@/lib/server/http'
import { getSession } from '@/lib/server/session'
import { createStudentRecords } from '@/lib/server/students'
import { profileFieldsSchema } from '@/lib/schema'

/* Recovery path: a signed-in user whose profile was never written (e.g. the browser closed mid-registration)
   completes it here. Identity comes from the verified session cookie, never from the request body. */

const bodySchema = z.object({ profile: profileFieldsSchema })

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: 'origin' }, 403)
  if (!firebaseConfigured()) return json({ error: 'not-configured' }, 503)

  const session = await getSession()
  if (!session) return json({ error: 'signed-out' }, 401)
  if (session.isAdmin) return json({ error: 'reserved' }, 403)

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return json({ error: 'invalid', field: issue?.path.at(-1), message: issue?.message }, 400)
  }

  try {
    await createStudentRecords(session.uid, session.email, parsed.data.profile)
    return json({ ok: true, next: '/app' })
  } catch (error) {
    logError('finish registration failed', error)
    return json({ error: 'failed' }, 500)
  }
}

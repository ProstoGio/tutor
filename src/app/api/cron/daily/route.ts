import { timingSafeEqual } from 'node:crypto'
import { firebaseConfigured } from '@/lib/server/firebase'
import { logError } from '@/lib/server/http'
import { rollAllStudents } from '@/lib/server/grade-rollover'
import { sweepImages } from '@/lib/server/images'

/* GET /api/cron/daily — run by Vercel Cron (vercel.json), which sends "Authorization: Bearer
   $CRON_SECRET". Anyone else gets 401. It moves students into the new school year once 1 September
   (Tbilisi) has come, and deletes quiz pictures no quiz uses any more. Safe to run any number of times. */

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim()
  const given = req.headers.get('authorization') ?? ''
  if (!secret) return false
  const a = Buffer.from(given)
  const b = Buffer.from(`Bearer ${secret}`)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!firebaseConfigured()) return Response.json({ error: 'not-configured' }, { status: 503 })
  try {
    const students = await rollAllStudents()
    const images = await sweepImages()
    return Response.json({ ok: true, students, images })
  } catch (error) {
    logError('cron: daily', error)
    return Response.json({ error: 'failed' }, { status: 500 })
  }
}

import { cookies } from 'next/headers'
import { adminAuth, firebaseConfigured } from '@/lib/server/firebase'
import { FRESH_SIGN_IN_SECONDS, json, logError, sameOrigin, setSessionCookie } from '@/lib/server/http'
import { hasStudentProfile, isAdminIdentity, isAdminUser, mainAdminRevoked, SESSION_COOKIE } from '@/lib/server/session'

/* POST: turns a fresh Firebase sign-in into an httpOnly session cookie and says where to go next.
   DELETE: signs out (clears the cookie; with ?everywhere=1 also revokes every device's session). */

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: 'origin' }, 403)
  if (!firebaseConfigured()) return json({ error: 'not-configured' }, 503)

  const body = (await req.json().catch(() => null)) as { idToken?: unknown } | null
  if (typeof body?.idToken !== 'string') return json({ error: 'bad-request' }, 400)

  try {
    const decoded = await (await adminAuth()).verifyIdToken(body.idToken, true)
    if (Date.now() / 1000 - decoded.auth_time > FRESH_SIGN_IN_SECONDS) return json({ error: 'stale' }, 401)

    const main = isAdminIdentity(decoded.email, decoded.email_verified)
    // The admin email must be verified before it gets admin rights; until then, no session at all,
    // so an unverified admin address can never be used as a student account either.
    if (!main && decoded.email?.toLowerCase() === process.env.ADMIN_EMAIL?.trim().toLowerCase()) {
      return json({ error: 'admin-unverified' }, 403)
    }

    // Another admin removed the main admin's access: no session (the address can't be a student either).
    if (main && (await mainAdminRevoked())) return json({ error: 'admin-removed' }, 403)

    const admin = await isAdminUser(decoded.uid, decoded.email, decoded.email_verified)
    await setSessionCookie(body.idToken)
    if (admin) return json({ ok: true, next: '/admin' })
    const profile = await hasStudentProfile(decoded.uid)
    return json({ ok: true, next: profile ? '/app' : '/register/finish' })
  } catch (error) {
    logError('sign-in failed', error)
    return json({ error: 'invalid' }, 401)
  }
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return json({ error: 'origin' }, 403)
  const everywhere = new URL(req.url).searchParams.get('everywhere') === '1'
  const store = await cookies()
  const value = store.get(SESSION_COOKIE)?.value
  store.delete(SESSION_COOKIE)
  if (value && firebaseConfigured()) {
    try {
      const auth = await adminAuth()
      const decoded = await auth.verifySessionCookie(value)
      // Revoking invalidates every session cookie of this user (all devices). A normal sign-out only
      // clears this device's cookie; "sign out everywhere" revokes.
      if (everywhere) await auth.revokeRefreshTokens(decoded.sub)
    } catch {
      /* already invalid: nothing to revoke */
    }
  }
  return json({ ok: true })
}

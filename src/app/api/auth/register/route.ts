import { z } from 'zod'
import { adminAuth, firebaseConfigured } from '@/lib/server/firebase'
import { FRESH_SIGN_IN_SECONDS, json, logError, sameOrigin, setSessionCookie } from '@/lib/server/http'
import { adminEmail, isAdminUser } from '@/lib/server/session'
import { createStudentRecords } from '@/lib/server/students'
import { profileFieldsSchema } from '@/lib/schema'

/* Completes a student registration.
   1. The browser has just created the Firebase Auth user (password handled by Firebase only).
   2. It posts the fresh ID token + profile fields here.
   3. We verify the token, validate the fields, and create all Firestore records in one transaction.
   4. If that fails for a brand-new account, the Auth user is deleted so no account is left without a profile.
      (An older profile-less account — e.g. the browser closed mid-way — is sent to /register/finish instead.) */

const bodySchema = z.object({ idToken: z.string().min(1), profile: profileFieldsSchema, newAccount: z.boolean() })

/** Accounts younger than this count as "just created" and are rolled back if the profile can't be written. */
const NEW_ACCOUNT_MS = 10 * 60 * 1000

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: 'origin' }, 403)
  if (!firebaseConfigured()) return json({ error: 'not-configured' }, 503)

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return json({ error: 'invalid', field: issue?.path.at(-1), message: issue?.message }, 400)
  }
  const { idToken, profile, newAccount } = parsed.data

  const auth = await adminAuth()
  let uid: string
  let email: string
  try {
    const decoded = await auth.verifyIdToken(idToken, true)
    if (Date.now() / 1000 - decoded.auth_time > FRESH_SIGN_IN_SECONDS) return json({ error: 'stale' }, 401)
    if (!decoded.email) return json({ error: 'invalid' }, 400)
    uid = decoded.uid
    email = decoded.email
  } catch (error) {
    logError('register: token rejected', error)
    return json({ error: 'invalid-token' }, 401)
  }

  // The admin address can never become a student account.
  if (email.toLowerCase() === adminEmail()) return json({ error: 'reserved' }, 403)
  // Nor can an account the tutor made an admin.
  if (await isAdminUser(uid, email, false)) return json({ error: 'reserved' }, 403)

  try {
    await createStudentRecords(uid, email, profile)
    await setSessionCookie(idToken)
    return json({ ok: true, next: '/app' })
  } catch (error) {
    logError('register: profile write failed', error)
    if (newAccount) {
      try {
        const user = await auth.getUser(uid)
        if (Date.now() - new Date(user.metadata.creationTime).getTime() < NEW_ACCOUNT_MS) await auth.deleteUser(uid)
      } catch (cleanupError) {
        logError('register: rollback failed', cleanupError)
      }
    }
    return json({ error: 'failed' }, 500)
  }
}

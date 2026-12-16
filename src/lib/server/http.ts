import 'server-only'
import { cookies } from 'next/headers'
import { SESSION_COOKIE, SESSION_DAYS } from './session'
import { adminAuth } from './firebase'

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/** Only our own pages may call the auth routes (CSRF protection on top of SameSite=Lax). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin')
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  if (!origin || !host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

/** Sessions are minted only from a sign-in made in the last 5 minutes, so an old leaked ID token is useless. */
export const FRESH_SIGN_IN_SECONDS = 5 * 60

export async function setSessionCookie(idToken: string): Promise<void> {
  const expiresIn = SESSION_DAYS * 24 * 60 * 60 * 1000
  const session = await (await adminAuth()).createSessionCookie(idToken, { expiresIn })
  ;(await cookies()).set(SESSION_COOKIE, session, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: expiresIn / 1000,
  })
}

export function logError(context: string, error: unknown) {
  const code = (error as { code?: string }).code
  console.error(`[tutor] ${context}:`, code ?? (error instanceof Error ? `${error.name}: ${error.message}` : String(error)))
}

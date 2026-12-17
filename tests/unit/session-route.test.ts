import { beforeEach, describe, expect, it, vi } from 'vitest'

/* The sign-in route with Firebase and cookies replaced by fakes: checks the security decisions
   (origin, fresh sign-in, admin rules, where each user is sent) without a network. */

const jar = new Map<string, string>()
const fake = {
  token: { uid: 'u1', email: 'nino@example.com', email_verified: false, auth_time: 0 },
  profileExists: true,
  mainRemoved: false,
  revoked: [] as string[],
}

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined),
    set: (k: string, v: string) => jar.set(k, v),
    delete: (k: string) => jar.delete(k),
  }),
}))

vi.mock('@/lib/server/firebase', () => ({
  firebaseConfigured: () => true,
  adminAuth: async () => ({
    verifyIdToken: async (t: string) => {
      if (t !== 'good') throw Object.assign(new Error('bad'), { code: 'auth/argument-error' })
      return fake.token
    },
    createSessionCookie: async () => 'session-value',
    verifySessionCookie: async () => ({ sub: 'u1' }),
    revokeRefreshTokens: async (uid: string) => void fake.revoked.push(uid),
  }),
  db: () => ({
    doc: (path: string) => ({
      get: async () => ({
        exists: path.startsWith('users/') ? fake.profileExists : path === 'adminSettings/main' && fake.mainRemoved,
        data: () => (path === 'adminSettings/main' && fake.mainRemoved ? { revoked: true } : undefined),
      }),
    }),
  }),
}))

const { POST, DELETE } = await import('@/app/api/auth/session/route')

const req = (body: unknown, origin = 'https://tutor.test', method = 'POST', path = '') =>
  new Request(`https://tutor.test/api/auth/session${path}`, {
    method,
    headers: { origin, host: 'tutor.test', 'content-type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  })

const now = () => Math.floor(Date.now() / 1000)

beforeEach(() => {
  jar.clear()
  fake.token = { uid: 'u1', email: 'nino@example.com', email_verified: false, auth_time: now() }
  fake.profileExists = true
  fake.mainRemoved = false
  fake.revoked = []
  process.env.ADMIN_EMAIL = 'tutor@example.com'
})

describe('POST /api/auth/session', () => {
  it('rejects calls from another site', async () => {
    const res = await POST(req({ idToken: 'good' }, 'https://evil.test'))
    expect(res.status).toBe(403)
    expect(jar.size).toBe(0)
  })

  it('rejects a missing or invalid token', async () => {
    expect((await POST(req({}))).status).toBe(400)
    expect((await POST(req({ idToken: 'forged' }))).status).toBe(401)
    expect(jar.size).toBe(0)
  })

  it('refuses an old sign-in (stolen token replay)', async () => {
    fake.token.auth_time = now() - 10 * 60
    const res = await POST(req({ idToken: 'good' }))
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'stale' })
    expect(jar.size).toBe(0)
  })

  it('gives the main admin no session once another admin removed its access', async () => {
    fake.token = { uid: 'm1', email: 'tutor@example.com', email_verified: true, auth_time: now() }
    expect(await (await POST(req({ idToken: 'good' }))).json()).toEqual({ ok: true, next: '/admin' })
    jar.clear()
    fake.mainRemoved = true
    const res = await POST(req({ idToken: 'good' }))
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'admin-removed' })
    expect(jar.size).toBe(0)
  })

  it('sends a student with a profile to /app and sets the cookie', async () => {
    const res = await POST(req({ idToken: 'good' }))
    expect(await res.json()).toEqual({ ok: true, next: '/app' })
    expect(jar.get('tutor_session')).toBe('session-value')
  })

  it('sends a student without a profile to finish registration', async () => {
    fake.profileExists = false
    expect(await (await POST(req({ idToken: 'good' }))).json()).toEqual({ ok: true, next: '/register/finish' })
  })

  it('makes only the verified admin email an admin', async () => {
    fake.token = { ...fake.token, email: 'Tutor@Example.com', email_verified: true }
    expect(await (await POST(req({ idToken: 'good' }))).json()).toEqual({ ok: true, next: '/admin' })
  })

  it('gives no session at all to the admin email before it is verified', async () => {
    fake.token = { ...fake.token, email: 'tutor@example.com', email_verified: false }
    const res = await POST(req({ idToken: 'good' }))
    expect(res.status).toBe(403)
    expect(jar.size).toBe(0)
  })
})

describe('DELETE /api/auth/session', () => {
  it('clears the cookie, and revokes every device only when asked', async () => {
    jar.set('tutor_session', 'x')
    await DELETE(req(null, 'https://tutor.test', 'DELETE'))
    expect(jar.size).toBe(0)
    expect(fake.revoked).toEqual([])

    jar.set('tutor_session', 'x')
    await DELETE(req(null, 'https://tutor.test', 'DELETE', '?everywhere=1'))
    expect(fake.revoked).toEqual(['u1'])
  })

  it('rejects sign-out requests from another site', async () => {
    jar.set('tutor_session', 'x')
    expect((await DELETE(req(null, 'https://evil.test', 'DELETE'))).status).toBe(403)
    expect(jar.has('tutor_session')).toBe(true)
  })
})

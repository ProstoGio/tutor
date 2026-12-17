import { beforeEach, describe, expect, it, vi } from 'vitest'

/* The admin settings Server Action with the session and database replaced by fakes. */

const state = { role: 'admin' as 'admin' | 'student' | 'signed-out', saved: [] as unknown[] }

vi.mock('@/lib/server/session', () => {
  class AuthError extends Error {}
  return {
    AuthError,
    requireAdmin: async () => {
      if (state.role !== 'admin') throw new AuthError(state.role === 'student' ? 'forbidden' : 'signed-out')
      return { uid: 'a', email: 'tutor@example.com', emailVerified: true, isAdmin: true, isMainAdmin: true }
    },
  }
})
vi.mock('@/lib/server/admin', () => ({
  saveCalendarSettings: async (next: unknown, actor: string) => void state.saved.push({ next, actor }),
}))

const { updateCalendarSettings } = await import('@/app/admin/settings/actions')
const good = { summerStart: '06-10', summerEnd: '08-31', semesterTwoStart: '01-15' }

beforeEach(() => {
  state.role = 'admin'
  state.saved = []
})

describe('updateCalendarSettings', () => {
  it('saves valid settings and records the admin as the actor', async () => {
    expect(await updateCalendarSettings(good)).toEqual({ ok: true, data: null })
    expect(state.saved).toEqual([{ next: good, actor: 'tutor@example.com' }])
  })

  it.each(['student', 'signed-out'] as const)('refuses a %s caller and saves nothing', async (role) => {
    state.role = role
    const res = await updateCalendarSettings(good)
    expect(res.ok).toBe(false)
    expect(state.saved).toEqual([])
  })

  it('re-validates on the server and names the bad field', async () => {
    const res = await updateCalendarSettings({ ...good, semesterTwoStart: '07-01' })
    expect(res).toMatchObject({ ok: false, field: 'semesterTwoStart' })
    expect(await updateCalendarSettings({ summerStart: 'x' })).toMatchObject({ ok: false })
    expect(await updateCalendarSettings(null)).toMatchObject({ ok: false })
    expect(state.saved).toEqual([])
  })

  it('drops extra fields a browser might add', async () => {
    await updateCalendarSettings({ ...good, currentSchoolYear: '1999-2000', admin: true })
    expect(state.saved).toEqual([{ next: good, actor: 'tutor@example.com' }])
  })
})

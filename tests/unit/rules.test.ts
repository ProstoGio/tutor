import { afterEach, describe, expect, it, vi } from 'vitest'
import { calendarSettingsSchema, questionSchema, registerFormSchema, toPublicQuestion } from '@/lib/schema'
import { isAdminIdentity } from '@/lib/server/session'

describe('who is the admin', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('is only the verified owner of ADMIN_EMAIL, case-insensitively', () => {
    vi.stubEnv('ADMIN_EMAIL', ' Tutor@Example.com ')
    expect(isAdminIdentity('tutor@example.com', true)).toBe(true)
    expect(isAdminIdentity('TUTOR@example.COM', true)).toBe(true)
    expect(isAdminIdentity('tutor@example.com', false)).toBe(false)
    expect(isAdminIdentity('tutor@example.com.evil.io', true)).toBe(false)
    expect(isAdminIdentity(undefined, true)).toBe(false)
  })

  it('is nobody when ADMIN_EMAIL is not set', () => {
    vi.stubEnv('ADMIN_EMAIL', '')
    expect(isAdminIdentity('', true)).toBe(false)
    expect(isAdminIdentity('anyone@example.com', true)).toBe(false)
  })
})

describe('registration form', () => {
  const ok = { email: ' Nino@Example.com ', password: 'physics101', name: ' Nino ', surname: 'Beridze', grade: 10, dateOfBirth: '2010-05-04', phone: '+995 555 12 34 56' }

  it('accepts a valid student and normalises email and name', () => {
    const r = registerFormSchema.safeParse(ok)
    expect(r.success).toBe(true)
    expect(r.data).toMatchObject({ email: 'nino@example.com', name: 'Nino' })
  })

  it.each([
    ['grade outside 7–12', { grade: 6 }],
    ['grade 13', { grade: 13 }],
    ['short password', { password: 'abc1' }],
    ['password without a number', { password: 'onlyletters' }],
    ['empty name', { name: '   ' }],
    ['bad email', { email: 'nino@' }],
    ['bad phone', { phone: 'call me' }],
    ['date of birth in the future', { dateOfBirth: '2099-01-01' }],
  ])('rejects %s', (_label, patch) => {
    expect(registerFormSchema.safeParse({ ...ok, ...patch }).success).toBe(false)
  })

  it('ignores any role or admin flag a browser tries to send', () => {
    const r = registerFormSchema.safeParse({ ...ok, role: 'admin', isAdmin: true })
    expect(r.success).toBe(true)
    expect(r.data).not.toHaveProperty('role')
    expect(r.data).not.toHaveProperty('isAdmin')
  })
})

describe('calendar settings', () => {
  const base = { summerStart: '06-15', summerEnd: '08-31', semesterTwoStart: '01-01' }

  it('accepts the defaults and other sensible values', () => {
    expect(calendarSettingsSchema.safeParse(base).success).toBe(true)
    expect(calendarSettingsSchema.safeParse({ ...base, semesterTwoStart: '02-01', summerStart: '06-01' }).success).toBe(true)
  })

  it.each([
    ['impossible date', { summerStart: '02-30' }],
    ['wrong format', { summerEnd: '8/31' }],
    ['one-day summer', { summerEnd: '06-15' }],
    ['semester two in September', { semesterTwoStart: '09-15' }],
    ['semester two in summer', { semesterTwoStart: '06-20' }],
  ])('rejects %s', (_label, patch) => {
    expect(calendarSettingsSchema.safeParse({ ...base, ...patch }).success).toBe(false)
  })
})

describe('questions sent to students', () => {
  it('never include answer keys or marking guidance', () => {
    const questions = [
      { id: 'a', type: 'single', prompt: 'g?', options: [{ id: '1', text: '9.8', correct: true }, { id: '2', text: '10', correct: false }] },
      { id: 'b', type: 'multiple', prompt: 'vectors?', options: [{ id: '1', text: 'v', correct: true }, { id: '2', text: 'm', correct: false }] },
      { id: 'c', type: 'short', prompt: 'c?', accepted: ['3e8'], numeric: true, tolerance: { rel: 0.01 } },
      { id: 'd', type: 'long', prompt: 'explain', guidance: 'mention inertia' },
    ].map((q) => questionSchema.parse(q))
    const sent = JSON.stringify(questions.map(toPublicQuestion))
    for (const secret of ['correct', 'accepted', '3e8', 'tolerance', 'guidance', 'inertia']) expect(sent).not.toContain(secret)
  })

  it('rejects single-choice questions without exactly one correct option', () => {
    const q = { id: 'a', type: 'single', prompt: 'p', options: [{ id: '1', text: 'x', correct: true }, { id: '2', text: 'y', correct: true }] }
    expect(questionSchema.safeParse(q).success).toBe(false)
  })
})

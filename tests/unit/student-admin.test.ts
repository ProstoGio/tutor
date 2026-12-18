import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lessonState, lessonsOn, scheduleSchema } from '@/lib/schedule'
import { fakeFirestore } from '../helpers/fake-firestore'

describe('schedule rules', () => {
  it('sorts lessons and refuses overlaps or backwards times', () => {
    const ok = scheduleSchema.safeParse([
      { weekday: 2, start: '18:00', end: '19:00' },
      { weekday: 0, start: '16:00', end: '17:00' },
      { weekday: 2, start: '16:00', end: '17:30' },
    ])
    expect(ok.success && ok.data.map((s) => `${s.weekday} ${s.start}`)).toEqual(['0 16:00', '2 16:00', '2 18:00'])
    expect(scheduleSchema.safeParse([{ weekday: 1, start: '16:00', end: '17:00' }, { weekday: 1, start: '16:30', end: '17:30' }]).success).toBe(false)
    expect(scheduleSchema.safeParse([{ weekday: 1, start: '17:00', end: '16:00' }]).success).toBe(false)
    expect(scheduleSchema.safeParse([{ weekday: 7, start: '16:00', end: '17:00' }]).success).toBe(false)
    expect(scheduleSchema.safeParse([{ weekday: 1, start: '25:00', end: '26:00' }]).success).toBe(false)
  })

  it('finds the day’s lessons across students, earliest first', () => {
    const people = [
      { uid: 'a', schedule: [{ weekday: 3, start: '18:00', end: '19:00' }] },
      { uid: 'b', schedule: [{ weekday: 3, start: '15:00', end: '16:00' }, { weekday: 4, start: '15:00', end: '16:00' }] },
    ]
    // 2026-12-17 is a Thursday (weekday 3).
    expect(lessonsOn(people, '2026-12-17').map((l) => l.person.uid)).toEqual(['b', 'a'])
    expect(lessonState({ weekday: 3, start: '15:00', end: '16:00' }, 15 * 60 + 10)).toBe('now')
    expect(lessonState({ weekday: 3, start: '15:00', end: '16:00' }, 16 * 60)).toBe('done')
  })
})

let fake: ReturnType<typeof fakeFirestore>
const auth = {
  deleteUser: vi.fn(async () => {}),
  getUser: vi.fn(async (uid: string) => ({ uid, email: uid === 'mainUid' ? 'main@example.com' : `${uid}@example.com` })),
  getUserByEmail: vi.fn(),
  createUser: vi.fn(),
  revokeRefreshTokens: vi.fn(async () => {}),
}
vi.mock('@/lib/server/firebase', () => ({ db: () => fake, adminAuth: async () => auth }))
vi.mock('@/lib/server/session', () => ({
  adminEmail: () => 'main@example.com',
  mainAdminRevoked: async () => (await fake.doc('adminSettings/main').get()).data()?.revoked === true,
}))
const admin = await import('@/lib/server/student-admin')

describe('student tools', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fake = fakeFirestore({
      'users/s1': { role: 'student', name: 'Nino', surname: 'B', grade: 10, email: 'nino@example.com' },
      'users/s1/private/contact': { phone: '555' },
      'users/s1/years/2026-2027/activity/qz_s1_1': { quizId: 'qz' },
      'quizAttempts/qz_s1_1': { uid: 's1', quizId: 'qz' },
      'users/s2': { role: 'student', name: 'Luka', surname: 'K', grade: 9 },
      'quizAttempts/qz_s2_1': { uid: 's2', quizId: 'qz' },
      'quizzes/qz': { number: 1, attemptCount: 2 },
    })
  })

  it('saves a schedule the student can see, with an audit entry', async () => {
    await admin.saveSchedule('s1', [{ weekday: 0, start: '16:00', end: '17:00' }], 'tutor@example.com')
    expect(fake.store.get('users/s1')?.schedule).toEqual([{ weekday: 0, start: '16:00', end: '17:00' }])
    expect([...fake.store.values()].some((v) => v.action === 'student.schedule')).toBe(true)
    await expect(admin.saveSchedule('s1', [{ weekday: 0, start: '17:00', end: '16:00' }], 't')).rejects.toThrow(admin.StudentAdminError)
  })

  it('switches a student between attending and not attending, with an audit entry', async () => {
    await admin.setAttending('s1', false, 't')
    expect(fake.store.get('users/s1')).toMatchObject({ status: 'graduated', grade: 10 })
    await admin.setAttending('s1', true, 't')
    expect(fake.store.get('users/s1')?.status).toBe('active')
    expect([...fake.store.values()].filter((v) => String(v.action).startsWith('student.') && String(v.action).includes('attending'))).toHaveLength(2)
    await expect(admin.setAttending('nope', false, 't')).rejects.toThrow(admin.StudentAdminError)
  })

  it('keeps private notes apart and checks start dates fall in their school year', async () => {
    await admin.saveTutorNotes('s1', { firstLessonOn: '2025-10-01', yearStarts: { '2026-2027': '2026-09-14' }, notes: 'Strong in optics' }, 't')
    expect(await admin.readTutorNotes('s1')).toMatchObject({ firstLessonOn: '2025-10-01', yearStarts: { '2026-2027': '2026-09-14' }, notes: 'Strong in optics' })
    expect(fake.store.get('users/s1')?.notes).toBeUndefined() // not on the profile the student reads
    await expect(admin.saveTutorNotes('s1', { firstLessonOn: '', yearStarts: { '2026-2027': '2025-09-14' }, notes: '' }, 't')).rejects.toThrow('inside its school year')
  })

  it('removes a student and only their data', async () => {
    await admin.removeStudent('s1', 'tutor@example.com')
    expect(auth.deleteUser).toHaveBeenCalledWith('s1')
    const keys = [...fake.store.keys()]
    expect(keys.filter((k) => k.includes('s1') && !k.startsWith('adminAuditLogs'))).toEqual([])
    expect(fake.store.get('users/s2')).toBeDefined()
    expect(fake.store.get('quizAttempts/qz_s2_1')).toBeDefined()
    expect(fake.store.get('quizzes/qz')).toMatchObject({ attemptCount: 1 }) // only Luka's attempt counts now
  })

  it('grants admin to a non-student email, refuses student accounts and duplicates', async () => {
    auth.getUserByEmail.mockRejectedValueOnce(Object.assign(new Error('none'), { code: 'auth/user-not-found' }))
    auth.createUser.mockResolvedValueOnce({ uid: 'newAdmin' })
    expect(await admin.grantAdmin('Colleague@Example.com', 'main@example.com')).toEqual({ email: 'colleague@example.com', created: true })
    expect(fake.store.get('admins/newAdmin')).toMatchObject({ email: 'colleague@example.com' })

    auth.getUserByEmail.mockResolvedValueOnce({ uid: 's1' })
    await expect(admin.grantAdmin('nino@example.com', 'main@example.com')).rejects.toThrow('student account')
    await expect(admin.grantAdmin('main@example.com', 'main@example.com')).rejects.toThrow('main admin')

    await admin.revokeAdmin('newAdmin', 'student', 'main@example.com', 'mainUid')
    expect(fake.store.get('admins/newAdmin')).toBeUndefined()
    expect(auth.revokeRefreshTokens).toHaveBeenCalledWith('newAdmin')
    expect(auth.deleteUser).not.toHaveBeenCalledWith('newAdmin')
    await expect(admin.revokeAdmin('mainUid', 'student', 'main@example.com', 'mainUid')).rejects.toThrow('your own')
  })

  it('lets any admin remove another, the main admin included, and add it back', async () => {
    fake.store.set('admins/a2', { email: 'a2@example.com' })
    expect(await admin.revokeAdmin('a2', 'remove', 'a1@example.com', 'a1')).toEqual({ email: 'a2@example.com' })
    expect(fake.store.get('admins/a2')).toBeUndefined()
    expect(auth.deleteUser).toHaveBeenCalledWith('a2')
    expect([...fake.store.values()].some((v) => v.action === 'admin.remove' && v.actor === 'a1@example.com')).toBe(true)
    await expect(admin.revokeAdmin('a2', 'remove', 'a1@example.com', 'a1')).rejects.toThrow('no longer an admin')
    await expect(admin.revokeAdmin('a3', 'delete-everything', 'a1@example.com', 'a1')).rejects.toThrow('Choose')

    // The main admin: access switched off (account kept), never turned into a student, never by itself.
    auth.getUserByEmail.mockResolvedValue({ uid: 'mainUid' })
    await expect(admin.revokeAdmin('main', 'student', 'a1@example.com', 'a1')).rejects.toThrow('can’t become a student')
    await expect(admin.revokeAdmin('main', 'remove', 'main@example.com', 'mainUid')).rejects.toThrow('your own')
    expect(await admin.revokeAdmin('main', 'remove', 'a1@example.com', 'a1')).toEqual({ email: 'main@example.com' })
    expect(fake.store.get('adminSettings/main')).toMatchObject({ revoked: true, by: 'a1@example.com' })
    expect(auth.revokeRefreshTokens).toHaveBeenCalledWith('mainUid')
    expect(auth.deleteUser).not.toHaveBeenCalledWith('mainUid')
    expect((await admin.listAdmins()).some((a) => a.main)).toBe(false)

    expect(await admin.grantAdmin('Main@Example.com', 'a1@example.com')).toEqual({ email: 'main@example.com', created: false })
    expect(fake.store.get('adminSettings/main')).toMatchObject({ revoked: false })
    expect((await admin.listAdmins())[0]).toMatchObject({ main: true, email: 'main@example.com' })
    await expect(admin.grantAdmin('main@example.com', 'a1@example.com')).rejects.toThrow('already the main admin')
  })
})

import { describe, expect, it, vi } from 'vitest'
import { fakeFirestore } from '../helpers/fake-firestore'

let fake = fakeFirestore()
vi.mock('@/lib/server/firebase', () => ({ db: () => fake }))
vi.mock('firebase-admin/firestore', () => ({ FieldValue: { serverTimestamp: () => 'now' } }))
const roll = await import('@/lib/server/grade-rollover')

const student = (grade: number, yearId = '2025-2026', status = 'active') => ({ role: 'student', name: 'Nino', surname: 'B', grade, status, currentYearId: yearId })

describe('1 September', () => {
  it('moves 7–10 up, asks 11th graders, graduates 12th graders, keeps last year', async () => {
    fake = fakeFirestore({
      'users/a': student(9),
      'users/b': student(11),
      'users/c': student(12),
      'users/d': student(10, '2026-2027'), // already this year
      'users/a/years/2025-2026': { grade: 9, stats: { completed: 4 } },
      'users/t': { role: 'admin' },
    })
    expect(await roll.rollAllStudents('2026-2027')).toEqual({ moved: 3, failed: 0 })
    expect(fake.store.get('users/a')).toMatchObject({ grade: 10, status: 'active', currentYearId: '2026-2027' })
    expect(fake.store.get('users/b')).toMatchObject({ grade: 11, status: 'awaiting-12-decision', currentYearId: '2026-2027' })
    expect(fake.store.get('users/c')).toMatchObject({ grade: 12, status: 'graduated' })
    expect(fake.store.get('users/d')).toMatchObject({ grade: 10, currentYearId: '2026-2027' })
    expect(fake.store.get('users/a/years/2026-2027')).toMatchObject({ grade: 10 })
    expect(fake.store.get('users/a/years/2025-2026')).toEqual({ grade: 9, stats: { completed: 4 } })
    expect([...fake.store.values()].filter((v) => v.action === 'student.rollover')).toHaveLength(3)

    // Running again (the nightly job and a page load at once) changes nothing.
    expect(await roll.rollAllStudents('2026-2027')).toEqual({ moved: 0, failed: 0 })
    expect(await roll.rollStudent('a', '2026-2027')).toBe(0)
    expect(fake.store.get('users/a')).toMatchObject({ grade: 10 })
  })

  it('catches up a student who was away for two years, one year at a time', async () => {
    fake = fakeFirestore({ 'users/a': student(8, '2024-2025') })
    expect(await roll.rollStudent('a', '2026-2027')).toBe(2)
    expect(fake.store.get('users/a')).toMatchObject({ grade: 10, currentYearId: '2026-2027' })
  })
})

describe('11th → 12th grade', () => {
  it('turns a "yes" into a request the tutor confirms', async () => {
    fake = fakeFirestore({ 'users/b': student(11, '2026-2027', 'awaiting-12-decision') })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-03T10:00:00Z'))
    try {
      expect(await roll.twelfthState('b', 'awaiting-12-decision')).toBe('ask')
      expect(await roll.answerTwelfth('b', 'continue')).toBe('pending')
      expect(await roll.twelfthState('b', 'awaiting-12-decision')).toBe('pending')
      expect((await roll.pendingRequests()).map((r) => r.uid)).toEqual(['b'])
      expect(fake.store.get('users/b')).toMatchObject({ grade: 11 }) // not before the tutor confirms

      expect(await roll.decideTwelfth('b', true, 'tutor@example.com')).toEqual({ grade: 12, status: 'active' })
      expect(fake.store.get('users/b')).toMatchObject({ grade: 12, status: 'active' })
      expect(fake.store.get('users/b/years/2026-2027')).toMatchObject({ grade: 12 })
      expect(fake.store.get('gradeTransitionRequests/b_2026-2027')).toMatchObject({ state: 'approved', decidedBy: 'tutor@example.com' })
      expect(await roll.pendingRequests()).toEqual([])
      await expect(roll.decideTwelfth('b', true, 't')).rejects.toThrow('isn’t waiting')
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps a student who says no in 11th grade, with nothing for the tutor to confirm', async () => {
    fake = fakeFirestore({ 'users/b': student(11, '2026-2027', 'awaiting-12-decision') })
    expect(await roll.answerTwelfth('b', 'stop')).toBe('not-continuing')
    expect(fake.store.get('users/b')).toMatchObject({ grade: 11, status: 'not-continuing' })
    expect(await roll.pendingRequests()).toEqual([])
    await expect(roll.answerTwelfth('b', 'continue')).rejects.toThrow('nothing to answer')
    await expect(roll.answerTwelfth('b', 'maybe')).rejects.toThrow('Choose')
  })
})

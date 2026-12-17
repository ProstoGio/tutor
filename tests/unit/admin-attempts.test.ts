import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markStatus, summarize } from '@/lib/attempts'
import { questionSchema, type Question } from '@/lib/schema'
import { fakeFirestore } from '../helpers/fake-firestore'

const q = (raw: unknown) => questionSchema.parse(raw) as Question
const questions: Question[] = [
  q({ id: 's', type: 'single', prompt: 'Unit?', options: [{ id: 'a', text: 'J', correct: false }, { id: 'b', text: 'N', correct: true }] }),
  q({ id: 'l', type: 'long', prompt: 'Explain', points: 4, guidance: 'Mentions inertia' }),
  q({ id: 'l2', type: 'long', prompt: 'Explain again', points: 2 }),
]

describe('recounting', () => {
  it('turns points into a status', () => {
    expect(markStatus(4, 4)).toBe('correct')
    expect(markStatus(0, 4)).toBe('incorrect')
    expect(markStatus(3, 4)).toBe('partial')
  })

  it('counts partial answers and scores only decided points', () => {
    const o = summarize({
      s: { status: 'correct', awarded: 1, possible: 1 },
      l: { status: 'partial', awarded: 3, possible: 4 },
      l2: { status: 'pending', awarded: 0, possible: 2 },
    })
    expect(o).toMatchObject({ correct: 1, partial: 1, pending: 1, pointsAwarded: 4, pointsPossible: 7, scorePct: 80, status: 'awaiting-review' })
  })
})

let fake: ReturnType<typeof fakeFirestore>
vi.mock('@/lib/server/firebase', () => ({ db: () => fake }))
vi.mock('@/lib/server/http', () => ({ logError: () => {} }))

const student = await import('@/lib/server/attempts')
const admin = await import('@/lib/server/admin-attempts')
const START = Date.parse('2026-12-17T10:00:00Z')

async function finishedAttempt(answers: Record<string, unknown>) {
  const { attemptId } = (await student.startAttempt('u1', 10, 'qz')) as { attemptId: string }
  await student.finishAttempt('u1', attemptId, answers)
  return attemptId
}

describe('marking and reopening', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(START)
    fake = fakeFirestore({
      'users/u1': { role: 'student', name: 'Nino', surname: 'B', grade: 10, currentYearId: '2026-2027' },
      'quizzes/qz': { status: 'published', grade: 10, currentVersion: 1, number: 3 },
      'quizzes/qz/versions/1': { number: 3, topicName: 'Mechanics', subtopicNames: [], durationMin: 10, questions },
    })
  })
  afterEach(() => vi.useRealTimers())

  it('marks written answers and updates attempt, activity and quiz badge together', async () => {
    const id = await finishedAttempt({ s: 'b', l: 'Because of inertia', l2: 'Some text' })
    expect(fake.store.get(`quizAttempts/${id}`)).toMatchObject({ pending: 2, scorePct: 100 })

    const res = await admin.saveMarks(id, { l: { awarded: 3, feedback: 'Good, but name the law.' } }, 'tutor@example.com')
    expect(res).toEqual({ pending: 1, scorePct: 80 })

    await admin.saveMarks(id, { l2: { awarded: 0 } }, 'tutor@example.com')
    const attempt = fake.store.get(`quizAttempts/${id}`)!
    expect(attempt).toMatchObject({ correct: 1, partial: 1, incorrect: 1, pending: 0, pointsAwarded: 4, scorePct: 57.1, markedBy: 'tutor@example.com' })
    expect((attempt.results as Record<string, unknown>).l).toEqual({ status: 'partial', awarded: 3, possible: 4, feedback: 'Good, but name the law.' })
    expect((attempt.results as Record<string, unknown>).l2).toEqual({ status: 'incorrect', awarded: 0, possible: 2 })
    expect(fake.store.get(`users/u1/years/2026-2027/activity/${id}`)).toMatchObject({ status: 'graded', partial: 1, pending: 0, scorePct: 57.1 })
    expect(fake.store.get('users/u1/quizStatus/qz')).toMatchObject({ scorePct: 57.1 })
    expect([...fake.store.entries()].filter(([k, v]) => k.startsWith('adminAuditLogs/') && v.action === 'attempt.mark')).toHaveLength(2)

    // The student's page shows the new numbers; the tutor's review keeps the comment.
    const page = await student.readQuizPage('u1', 10, 'qz')
    if (page.kind !== 'result') throw new Error(page.kind)
    expect(page.result.outcome).toMatchObject({ partial: 1, pending: 0, scorePct: 57.1 })
    const review = await student.toReview(id, fake.store.get(`quizAttempts/${id}`)!)
    expect(review.questions[1].result).toMatchObject({ status: 'partial', feedback: 'Good, but name the law.' })
  })

  it('refuses marks that don’t fit', async () => {
    const id = await finishedAttempt({ s: 'b', l: 'text' })
    await expect(admin.saveMarks(id, { l: { awarded: 5 } }, 't')).rejects.toThrow('at most')
    await expect(admin.saveMarks(id, { s: { awarded: 1 } }, 't')).rejects.toThrow('Only written answers')
    await expect(admin.saveMarks(id, { l2: { awarded: 1 } }, 't')).rejects.toThrow('blank') // left blank
    await expect(admin.saveMarks(id, { l: { awarded: 1.5 } }, 't')).rejects.toThrow('whole')
    await expect(admin.saveMarks(id, {}, 't')).rejects.toThrow()
    expect(fake.store.get(`quizAttempts/${id}`)).toMatchObject({ pending: 1 }) // nothing changed
  })

  it('reopens without losing the old attempt, and only once', async () => {
    const id = await finishedAttempt({ s: 'a' })
    await admin.reopenQuiz(id, 'Was ill during the quiz', 'tutor@example.com')

    expect(fake.store.get('users/u1/quizStatus/qz')).toMatchObject({ state: 'available', resetCount: 1, lastAttemptId: id, reopenedBy: 'tutor@example.com' })
    expect(fake.store.get(`quizAttempts/${id}`)).toMatchObject({ status: 'submitted', incorrect: 1, reopenReason: 'Was ill during the quiz' })
    expect(fake.store.get(`users/u1/years/2026-2027/activity/${id}`)).toBeDefined()
    await expect(admin.reopenQuiz(id, '', 't')).rejects.toThrow(admin.MarkingError)

    // The student sees it as new and starts a second, separate attempt.
    expect((await student.readQuizPage('u1', 10, 'qz')).kind).toBe('start')
    expect(await student.startAttempt('u1', 10, 'qz')).toEqual({ attemptId: 'qz_u1_2' })

    const rows = await admin.listStudentAttempts('u1')
    expect(rows.map((r) => [r.attemptId, r.status, r.canReopen])).toEqual(
      expect.arrayContaining([
        [id, 'submitted', false],
        ['qz_u1_2', 'in_progress', false],
      ]),
    )
  })

  it('lists attempts that need marking with the student’s name, and gives the tutor the notes', async () => {
    const id = await finishedAttempt({ l: 'text' })
    const queue = await admin.listMarkingQueue()
    expect(queue).toHaveLength(1)
    expect(queue[0]).toMatchObject({ attemptId: id, pending: 1, student: { name: 'Nino', grade: 10 } })
    const view = await admin.readAttemptForMarking(id)
    expect(view?.guidance).toEqual({ l: 'Mentions inertia' })
    expect(view?.canReopen).toBe(true)
  })
})

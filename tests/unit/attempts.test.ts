import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanAnswers, endOf, formatDuration, inOrder, outcome, SAVE_GRACE_MS, shuffledOrder, toleranceLabel, toReviewQuestion } from '@/lib/attempts'
import { questionSchema, toPublicQuestion, type Question } from '@/lib/schema'
import { fakeFirestore } from '../helpers/fake-firestore'

const q = (raw: unknown) => questionSchema.parse(raw) as Question

const questions: Question[] = [
  q({ id: 's', type: 'single', prompt: 'Unit of force?', options: [{ id: 'a', text: 'J', correct: false }, { id: 'b', text: 'N', correct: true }] }),
  q({
    id: 'm',
    type: 'multiple',
    prompt: 'Vectors?',
    points: 2,
    options: [
      { id: 'a', text: 'velocity', correct: true },
      { id: 'b', text: 'mass', correct: false },
      { id: 'c', text: 'force', correct: true },
    ],
  }),
  q({ id: 'n', type: 'short', prompt: 'g?', accepted: ['9.8'], numeric: true, tolerance: { rel: 0.02 } }),
  q({ id: 'l', type: 'long', prompt: 'Explain', guidance: 'secret marking notes' }),
]
const pub = questions.map(toPublicQuestion)

describe('question order', () => {
  const ids = Array.from({ length: 12 }, (_, i) => `q${i}`)

  it('is a stable permutation that differs between students', () => {
    const a = shuffledOrder(ids, 'qz_alice_1')
    expect(shuffledOrder(ids, 'qz_alice_1')).toEqual(a)
    expect([...a].sort()).toEqual([...ids].sort())
    const orders = new Set(['qz_alice_1', 'qz_bob_1', 'qz_nino_1', 'qz_alice_2'].map((s) => shuffledOrder(ids, s).join()))
    expect(orders.size).toBe(4)
  })

  it('applies a saved order and tolerates old or broken ones', () => {
    const items = ['a', 'b', 'c'].map((id) => ({ id }))
    expect(inOrder(items, ['c', 'a', 'b']).map((x) => x.id)).toEqual(['c', 'a', 'b'])
    expect(inOrder(items, undefined)).toBe(items)
    expect(inOrder(items, ['c', 'zz', 'c', 7]).map((x) => x.id)).toEqual(['c', 'a', 'b'])
  })
})

describe('cleanAnswers', () => {
  it('keeps only known questions, real options and text within limits', () => {
    const out = cleanAnswers(pub, {
      s: 'zzz', // not an option
      m: ['c', 'a', 'a', 'nope'],
      n: '  ',
      l: 'x'.repeat(20_000),
      other: 'ignored',
      __proto__: 'ignored',
    })
    expect(out).toEqual({ m: ['a', 'c'], l: 'x'.repeat(10_000) })
  })

  it('rejects non-objects', () => {
    expect(cleanAnswers(pub, null)).toEqual({})
    expect(cleanAnswers(pub, ['s'])).toEqual({})
    expect(cleanAnswers(pub, 'b')).toEqual({})
  })
})

describe('outcome', () => {
  it('grades, keeps written answers pending and leaves them out of the percentage', () => {
    const o = outcome(questions, { s: 'b', m: ['a'], n: '9.7 m/s^2', l: 'Because of inertia' })
    expect(o).toMatchObject({ correct: 2, incorrect: 1, unanswered: 0, pending: 1, pointsAwarded: 2, pointsPossible: 5, status: 'awaiting-review' })
    expect(o.scorePct).toBe(50) // 2 of the 4 auto-marked points
  })

  it('has no percentage while only written answers exist', () => {
    const only = [questions[3]]
    expect(outcome(only, { l: 'text' }).scorePct).toBeNull()
    expect(outcome(only, {}).scorePct).toBe(0) // unanswered counts as 0, not pending
  })
})

describe('time', () => {
  it('ends at the deadline when time ran out', () => {
    expect(endOf(1_000, 5_000)).toEqual({ endedAt: 1_000, endedBy: 'submitted' })
    expect(endOf(9_000, 5_000)).toEqual({ endedAt: 5_000, endedBy: 'time-up' })
  })

  it('formats durations', () => {
    expect(formatDuration(45)).toBe('45 s')
    expect(formatDuration(725)).toBe('12 min 5 s')
    expect(formatDuration(600)).toBe('10 min')
    expect(formatDuration(3780)).toBe('1 h 3 min')
  })

  it('labels tolerances', () => {
    expect(toleranceLabel({ rel: 0.02 })).toBe('±2%')
    expect(toleranceLabel({ abs: 0.1 })).toBe('±0.1')
    expect(toleranceLabel({})).toBeNull()
  })
})

describe('review questions', () => {
  it('show the answer key but never the tutor’s marking notes', () => {
    const r = toReviewQuestion(questions[3], 'text', { status: 'pending', awarded: 0, possible: 1 })
    expect(JSON.stringify(r)).not.toContain('secret')
    expect(toReviewQuestion(questions[0], 'a', undefined)).toMatchObject({ correctOptionIds: ['b'], result: { status: 'unanswered' } })
  })
})

/* ---------- the server flow, on an in-memory Firestore ---------- */

let fake: ReturnType<typeof fakeFirestore>
vi.mock('@/lib/server/firebase', () => ({ db: () => fake }))
vi.mock('@/lib/server/http', () => ({ logError: () => {} }))

const server = await import('@/lib/server/attempts')
const START = Date.parse('2026-12-17T10:00:00Z')

function seed() {
  fake = fakeFirestore({
    'quizzes/qz': { status: 'published', grade: 10, currentVersion: 1, attemptCount: 0, name: 'Forces check' },
    'quizzes/qz/versions/1': { name: 'Forces check', topicName: 'Mechanics', subtopicNames: ['Forces'], durationMin: 10, questions },
    'quizzes/g9': { status: 'published', grade: 9, currentVersion: 1 },
    'quizzes/draft': { status: 'draft', grade: 10, currentVersion: 1 },
  })
}

describe('attempt server flow', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(START)
    seed()
  })
  afterEach(() => vi.useRealTimers())

  it('starts once, with a deadline from the server clock', async () => {
    const a = await server.startAttempt('u1', 10, 'qz')
    const b = await server.startAttempt('u1', 10, 'qz')
    expect(a).toEqual({ attemptId: 'qz_u1_1' })
    expect(b).toEqual(a)
    const doc = fake.store.get('quizAttempts/qz_u1_1')!
    expect((doc.deadline as { toMillis(): number }).toMillis()).toBe(START + 10 * 60_000)
    expect(fake.store.get('users/u1/quizStatus/qz')).toMatchObject({ state: 'in_progress', attemptId: 'qz_u1_1' })
    expect([...fake.store.keys()].filter((k) => k.startsWith('quizAttempts/'))).toHaveLength(1)
  })

  it('refuses another grade, drafts and unknown ids', async () => {
    await expect(server.startAttempt('u1', 10, 'g9')).rejects.toThrow(server.AttemptError)
    fake.store.set('users/u9', { role: 'student', grade: 10, status: 'graduated' })
    await expect(server.startAttempt('u9', 10, 'qz')).rejects.toThrow('no longer attend')
    await expect(server.startAttempt('u1', 10, 'draft')).rejects.toThrow(server.AttemptError)
    await expect(server.startAttempt('u1', 10, '../users/u2')).rejects.toThrow(server.AttemptError)
    expect((await server.readQuizPage('u1', 10, 'g9')).kind).toBe('unavailable')
  })

  it('sends the running quiz without answer keys', async () => {
    await server.startAttempt('u1', 10, 'qz')
    const page = await server.readQuizPage('u1', 10, 'qz')
    expect(page.kind).toBe('live')
    const json = JSON.stringify(page)
    expect(json).not.toContain('"correct"')
    expect(json).not.toContain('accepted')
    expect(json).not.toContain('secret')
  })

  it('gives each attempt its own saved question order', async () => {
    const { attemptId } = (await server.startAttempt('u1', 10, 'qz')) as { attemptId: string }
    const order = fake.store.get(`quizAttempts/${attemptId}`)!.order as string[]
    expect([...order].sort()).toEqual(['l', 'm', 'n', 's'])
    const page = await server.readQuizPage('u1', 10, 'qz')
    if (page.kind !== 'live') throw new Error(page.kind)
    expect(page.attempt.questions.map((x) => x.id)).toEqual(order)
  })

  it('autosaves cleaned answers and only for the owner', async () => {
    const { attemptId } = (await server.startAttempt('u1', 10, 'qz')) as { attemptId: string }
    expect(await server.saveAnswers('u1', attemptId, { s: 'b', m: ['x'] })).toMatchObject({ saved: true })
    expect(fake.store.get(`quizAttempts/${attemptId}`)!.answers).toEqual({ s: 'b' })
    await expect(server.saveAnswers('u2', attemptId, { s: 'a' })).rejects.toThrow(server.AttemptError)
  })

  it('submits once: grade, lock the quiz and record the activity together', async () => {
    const { attemptId } = (await server.startAttempt('u1', 10, 'qz')) as { attemptId: string }
    vi.setSystemTime(START + 125_000)
    await server.finishAttempt('u1', attemptId, { s: 'b', m: ['a', 'c'], n: '9.81', l: 'Inertia' })
    await server.finishAttempt('u1', attemptId, { s: 'a' }) // retry / double click: no change

    const attempt = fake.store.get(`quizAttempts/${attemptId}`)!
    expect(attempt).toMatchObject({ status: 'submitted', endedBy: 'submitted', correct: 3, pending: 1, scorePct: 100, timeSpentSec: 125 })
    expect(fake.store.get('users/u1/quizStatus/qz')).toMatchObject({ state: 'completed', scorePct: 100 })
    expect(fake.store.get(`users/u1/years/2026-2027/activity/${attemptId}`)).toMatchObject({
      quizName: 'Forces check',
      day: '2026-12-17',
      status: 'awaiting-review',
      correct: 3,
      pending: 1,
      pointsAwarded: 4,
      pointsPossible: 5,
    })
    expect(fake.store.get('users/u1/years/2026-2027')).toMatchObject({ grade: 10 })

    // Locked: starting again opens nothing, saving is refused, the page shows the numbers only.
    expect(await server.startAttempt('u1', 10, 'qz')).toEqual({ completed: true })
    expect(await server.saveAnswers('u1', attemptId, { s: 'a' })).toEqual({ closed: true })
    const page = await server.readQuizPage('u1', 10, 'qz')
    expect(page.kind).toBe('result')
    if (page.kind === 'result') expect(page.result.outcome).toMatchObject({ correct: 3, pending: 1, scorePct: 100 })
    // Nothing about individual questions or the right answers reaches the student.
    const json = JSON.stringify(page) + JSON.stringify(await server.readOwnAttempt('u1', 'qz', attemptId))
    for (const leak of ['questions', 'correctOptionIds', 'accepted', 'Inertia', 'Unit of force', 'secret']) expect(json).not.toContain(leak)
  })

  it('hands in the saved answers when time runs out while away', async () => {
    const { attemptId } = (await server.startAttempt('u1', 10, 'qz')) as { attemptId: string }
    await server.saveAnswers('u1', attemptId, { s: 'b' })
    vi.setSystemTime(START + 10 * 60_000 + SAVE_GRACE_MS + 1)

    // Too late: answers sent now don't count, and the attempt ends at the deadline.
    expect(await server.saveAnswers('u1', attemptId, { s: 'a' })).toEqual({ closed: true })
    const page = await server.readQuizPage('u1', 10, 'qz')
    expect(page.kind).toBe('result')
    if (page.kind === 'result') {
      expect(page.result.endedBy).toBe('time-up')
      expect(page.result.timeSpentSec).toBe(600)
      expect(page.result.outcome.correct).toBe(1)
    }
  })

  it('still accepts the last answers within the grace period', async () => {
    const { attemptId } = (await server.startAttempt('u1', 10, 'qz')) as { attemptId: string }
    vi.setSystemTime(START + 10 * 60_000 + 2_000)
    await server.finishAttempt('u1', attemptId, { s: 'b' })
    expect(fake.store.get(`quizAttempts/${attemptId}`)).toMatchObject({ correct: 1, endedBy: 'time-up', timeSpentSec: 600 })
  })

  it('finishes expired attempts for the quiz list', async () => {
    const { attemptId } = (await server.startAttempt('u1', 10, 'qz')) as { attemptId: string }
    const deadline = START + 10 * 60_000
    expect(await server.finishExpired('u1', [{ quizId: 'qz', attemptId, deadline }])).toEqual([])
    vi.setSystemTime(deadline + SAVE_GRACE_MS + 1)
    expect(await server.finishExpired('u1', [{ quizId: 'qz', attemptId, deadline }])).toEqual(['qz'])
    expect(fake.store.get('users/u1/quizStatus/qz')).toMatchObject({ state: 'completed' })
  })

  it('starts a new round after a reset, keeping the old attempt', async () => {
    const { attemptId } = (await server.startAttempt('u1', 10, 'qz')) as { attemptId: string }
    await server.finishAttempt('u1', attemptId, {})
    fake.store.set('users/u1/quizStatus/qz', { state: 'available', resetCount: 1 })
    expect(await server.startAttempt('u1', 10, 'qz')).toEqual({ attemptId: 'qz_u1_2' })
    expect(fake.store.get('quizAttempts/qz_u1_1')).toMatchObject({ status: 'submitted' })
  })
})

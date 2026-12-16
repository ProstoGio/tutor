import { describe, expect, it, vi } from 'vitest'

/* readQuizset with a fake Firestore: checks that grade visibility is enforced on the server. */

const calls: [string, string, unknown][] = []
const doc = (id: string, data: Record<string, unknown>) => ({ id, data: () => data })

const quizDocs = [
  doc('a', { number: 12, grade: 10, status: 'published', topicId: 'optics', subtopicIds: ['optics--lenses'], durationMin: 20, questionCount: 5, totalPoints: 5 }),
  // These must never reach a grade-10 student even if a query returned them.
  doc('b', { number: 3, grade: 9, status: 'published', topicId: 'optics', subtopicIds: [] }),
  doc('c', { number: 4, grade: 10, status: 'draft', topicId: 'optics', subtopicIds: [] }),
]

function collection(path: string) {
  const data: Record<string, ReturnType<typeof doc>[]> = {
    quizzes: quizDocs,
    'users/u1/quizStatus': [doc('a', { state: 'completed', scorePct: 90 })],
    topics: [
      doc('optics', { name: 'Optics', grades: [9, 10], order: 1 }),
      doc('statics', { name: 'Statics', grades: [7], order: 2 }),
      doc('old', { name: 'Old', grades: [10], order: 3, archived: true }),
    ],
    subtopics: [
      doc('optics--lenses', { topicId: 'optics', name: 'Lenses', grades: [10], order: 1 }),
      doc('optics--prisms', { topicId: 'optics', name: 'Prisms', grades: [9], order: 2 }),
    ],
  }
  const q = {
    where: (field: string, op: string, value: unknown) => {
      calls.push([field, op, value])
      return q
    },
    get: async () => ({ docs: data[path] ?? [] }),
  }
  return q
}

vi.mock('@/lib/server/firebase', () => ({
  db: () => ({ collection, doc: (p: string) => ({ get: async () => ({ data: () => (p === 'quizzes/b' ? quizDocs[1].data() : p === 'quizzes/a' ? quizDocs[0].data() : undefined) }) }) }),
}))

const { readQuizset, readQuizForGrade } = await import('@/lib/server/quizzes')

describe('readQuizset', () => {
  it('queries only the student’s grade and published quizzes', async () => {
    await readQuizset('u1', 10)
    expect(calls).toContainEqual(['grade', '==', 10])
    expect(calls).toContainEqual(['status', '==', 'published'])
  })

  it('drops other grades and drafts even if the query returned them', async () => {
    const { quizzes } = await readQuizset('u1', 10)
    expect(quizzes.map((q) => q.id)).toEqual(['a'])
    expect(quizzes[0]).toMatchObject({ state: 'completed', scorePct: 90, topicName: 'Optics', subtopicNames: ['Lenses'] })
  })

  it('offers only this grade’s active topics and subtopics as filters', async () => {
    const { topics } = await readQuizset('u1', 10)
    expect(topics.map((t) => t.id)).toEqual(['optics'])
    expect(topics[0].subtopics.map((s) => s.id)).toEqual(['optics--lenses'])
  })
})

describe('readQuizForGrade', () => {
  it('opens a quiz only for its own grade', async () => {
    expect(await readQuizForGrade('a', 10)).not.toBeNull()
    expect(await readQuizForGrade('b', 10)).toBeNull()
    expect(await readQuizForGrade('../users', 10)).toBeNull()
    expect(await readQuizForGrade('missing', 10)).toBeNull()
  })
})

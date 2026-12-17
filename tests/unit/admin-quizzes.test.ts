import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyQuestion, emptyQuiz, type EditorQuiz } from '@/lib/quiz-editor'
import { fakeFirestore } from '../helpers/fake-firestore'

let fake = fakeFirestore()
vi.mock('@/lib/server/firebase', () => ({ db: () => fake }))
vi.mock('firebase-admin/firestore', () => ({ FieldValue: { serverTimestamp: () => 'now' }, Timestamp: class {} }))

const { saveQuiz, deleteQuiz, setQuizArchived, readQuizForEditor, listAdminQuizzes } = await import('@/lib/server/admin-quizzes')

const question = { ...emptyQuestion('single'), id: 'q1', prompt: 'g?', options: [{ id: 'a', text: '9.8', correct: true }, { id: 'b', text: '10', correct: false }] }
const quiz = (over: Partial<EditorQuiz> = {}): EditorQuiz => ({ ...emptyQuiz(), grade: 10, topicId: 'kin', subtopicIds: ['kin--ff'], questions: [question], ...over })

beforeEach(() => {
  fake = fakeFirestore({
    'counters/quizNumber': { next: 1 },
    'topics/kin': { name: 'Kinematics', grades: [9, 10] },
    'topics/opt': { name: 'Optics', grades: [11] },
    'subtopics/kin--ff': { topicId: 'kin', name: 'Free fall', grades: [10] },
    'subtopics/opt--l': { topicId: 'opt', name: 'Lenses', grades: [11] },
  })
})

describe('numbering', () => {
  it('gives new quizzes the next free number, skipping numbers taken by hand', async () => {
    const a = await saveQuiz(null, quiz({ number: 2 }), 'admin', false)
    const b = await saveQuiz(null, quiz(), 'admin', false)
    const c = await saveQuiz(null, quiz(), 'admin', false)
    expect([a.number, b.number, c.number]).toEqual([2, 1, 3])
    expect(fake.store.get('counters/quizNumber')).toEqual({ next: 4 })
  })

  it('refuses a number another quiz already uses (across grades)', async () => {
    await saveQuiz(null, quiz({ number: 7 }), 'admin', false)
    await expect(saveQuiz(null, quiz({ number: 7, grade: 11 }), 'admin', false)).rejects.toThrow('Quiz N7 already exists')
  })

  it('frees the old number when a quiz is renumbered', async () => {
    const a = await saveQuiz(null, quiz({ number: 5 }), 'admin', false)
    await saveQuiz(a.id, quiz({ number: 6 }), 'admin', false)
    expect(fake.store.has('quizNumbers/5')).toBe(false)
    expect(fake.store.get('quizNumbers/6')).toEqual({ quizId: a.id })
    await expect(saveQuiz(null, quiz({ number: 5 }), 'admin', false)).resolves.toMatchObject({ number: 5 })
  })
})

describe('drafts and publishing', () => {
  it('keeps a draft invisible to students and its answers out of the summary', async () => {
    const a = await saveQuiz(null, quiz(), 'admin', false)
    const doc = fake.store.get(`quizzes/${a.id}`)!
    expect(doc.status).toBe('draft')
    expect(JSON.stringify(doc)).not.toContain('9.8')
    expect(JSON.stringify(fake.store.get(`quizzes/${a.id}/private/draft`))).toContain('9.8')
  })

  it('publishes an immutable version with names, and the summary students see', async () => {
    const a = await saveQuiz(null, quiz(), 'admin', true)
    expect(a).toMatchObject({ status: 'published', version: 1 })
    const doc = fake.store.get(`quizzes/${a.id}`)!
    expect(doc).toMatchObject({ status: 'published', grade: 10, topicName: 'Kinematics', subtopicNames: ['Free fall'], questionCount: 1, totalPoints: 1, currentVersion: 1 })
    expect(JSON.stringify(doc)).not.toContain('9.8')
    expect(fake.store.get(`quizzes/${a.id}/versions/1`)).toMatchObject({ version: 1, grade: 10 })
  })

  it('creates a new version only when the content changes, leaving old versions untouched', async () => {
    const a = await saveQuiz(null, quiz(), 'admin', true)
    const v1 = structuredClone(fake.store.get(`quizzes/${a.id}/versions/1`))
    expect((await saveQuiz(a.id, quiz(), 'admin', true)).version).toBe(1)
    const changed = { ...question, prompt: 'Free-fall acceleration?' }
    expect((await saveQuiz(a.id, quiz({ questions: [changed] }), 'admin', true)).version).toBe(2)
    expect(fake.store.get(`quizzes/${a.id}/versions/1`)).toEqual(v1)
  })

  it('saving a draft of a published quiz does not change what students see', async () => {
    const a = await saveQuiz(null, quiz(), 'admin', true)
    await saveQuiz(a.id, quiz({ durationMin: 99, grade: 9 }), 'admin', false)
    expect(fake.store.get(`quizzes/${a.id}`)).toMatchObject({ status: 'published', grade: 10, durationMin: 30, unpublishedChanges: true })
    const loaded = await readQuizForEditor(a.id)
    expect(loaded?.quiz).toMatchObject({ durationMin: 99, grade: 9 })
  })

  it('refuses to publish an incomplete quiz, listing the problems', async () => {
    await expect(saveQuiz(null, quiz({ subtopicIds: [] }), 'admin', true)).rejects.toMatchObject({ issues: [{ where: 'settings', message: 'Choose at least one subtopic' }] })
  })

  it('refuses a topic of another grade or a subtopic of another topic', async () => {
    await expect(saveQuiz(null, quiz({ topicId: 'opt', subtopicIds: ['opt--l'] }), 'admin', true)).rejects.toMatchObject({ field: 'topicId' })
    await expect(saveQuiz(null, quiz({ subtopicIds: ['opt--l'] }), 'admin', true)).rejects.toMatchObject({ field: 'subtopicIds' })
  })

  it('records publishing in the audit log', async () => {
    await saveQuiz(null, quiz(), 'tutor@example.com', true)
    const logs = [...fake.store.entries()].filter(([k]) => k.startsWith('adminAuditLogs/')).map(([, v]) => v)
    expect(logs).toEqual([expect.objectContaining({ action: 'quiz.publish', actor: 'tutor@example.com' })])
  })
})

describe('archive and delete', () => {
  it('archives and restores', async () => {
    const a = await saveQuiz(null, quiz(), 'admin', true)
    expect(await setQuizArchived(a.id, true, 'admin')).toBe('archived')
    expect(await setQuizArchived(a.id, false, 'admin')).toBe('published')
    const d = await saveQuiz(null, quiz(), 'admin', false)
    await setQuizArchived(d.id, true, 'admin')
    expect(await setQuizArchived(d.id, false, 'admin')).toBe('draft')
  })

  it('deletes an unattempted quiz with its versions, pictures and number', async () => {
    const pic = { id: 'img_abcdefghijklmnopqrstuvwx', w: 10, h: 10, alt: '' }
    fake.store.set(`questionImages/${pic.id}`, { type: 'image/png' })
    fake.store.set('questionImages/img_someoneelsesquizpicture1', { type: 'image/png' })
    const a = await saveQuiz(null, quiz({ number: 9, questions: [{ ...question, image: pic }] }), 'admin', true)
    await deleteQuiz(a.id, 'admin')
    expect([...fake.store.keys()].some((k) => k.startsWith(`quizzes/${a.id}`))).toBe(false)
    expect(fake.store.has(`questionImages/${pic.id}`)).toBe(false)
    expect(fake.store.has('questionImages/img_someoneelsesquizpicture1')).toBe(true)
    expect(fake.store.has('quizNumbers/9')).toBe(false)
    expect(await listAdminQuizzes()).toEqual([])
  })

  it('deletes a picture taken out of a draft, but keeps one a published version shows', async () => {
    const p1 = { id: 'img_firstpicturefirstpicture', w: 10, h: 10, alt: '' }
    const p2 = { id: 'img_secondpicturesecondpict', w: 10, h: 10, alt: '' }
    fake.store.set(`questionImages/${p1.id}`, { type: 'image/png' })
    fake.store.set(`questionImages/${p2.id}`, { type: 'image/png' })
    const a = await saveQuiz(null, quiz({ questions: [{ ...question, image: p1 }] }), 'admin', true)
    await saveQuiz(a.id, quiz({ questions: [{ ...question, image: p2 }] }), 'admin', false)
    expect(fake.store.has(`questionImages/${p1.id}`)).toBe(true) // students saw it in version 1
    await saveQuiz(a.id, quiz({ questions: [question] }), 'admin', false)
    expect(fake.store.has(`questionImages/${p2.id}`)).toBe(false) // never published
  })

  it('refuses to delete a quiz students have attempted', async () => {
    const a = await saveQuiz(null, quiz(), 'admin', true)
    fake.store.set(`quizzes/${a.id}`, { ...fake.store.get(`quizzes/${a.id}`)!, attemptCount: 3 })
    fake.store.set(`quizAttempts/${a.id}_s1_1`, { uid: 's1', quizId: a.id })
    await expect(deleteQuiz(a.id, 'admin')).rejects.toThrow('can only be archived')
    expect(fake.store.has(`quizzes/${a.id}/versions/1`)).toBe(true)
    expect((await readQuizForEditor(a.id))?.attemptCount).toBe(1) // counter corrected to the real attempts
  })

  it('lets a quiz be deleted once the students who took it are gone, even with an old count', async () => {
    const a = await saveQuiz(null, quiz(), 'admin', true)
    fake.store.set(`quizzes/${a.id}`, { ...fake.store.get(`quizzes/${a.id}`)!, attemptCount: 2 }) // their attempts were deleted
    expect((await readQuizForEditor(a.id))?.attemptCount).toBe(0) // the editor offers "Delete quiz"
    expect(fake.store.get(`quizzes/${a.id}`)).toMatchObject({ attemptCount: 0 })
    await deleteQuiz(a.id, 'admin')
    expect(fake.store.has(`quizzes/${a.id}`)).toBe(false)
  })
})

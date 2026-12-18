import { describe, expect, it } from 'vitest'
import { gradeQuestion } from '@/lib/grading'
import { editorQuizSchema, emptyQuestion, emptyQuiz, fingerprint, fromQuestions, isBlank, toPublishable, type EditorQuestion, type EditorQuiz } from '@/lib/quiz-editor'
import { toPublicQuestion } from '@/lib/schema'

const single = (): EditorQuestion => ({
  ...emptyQuestion('single'),
  id: 'q-g',
  prompt: 'What is g on Earth?',
  options: [
    { id: 'a', text: '9.8 m/s²', correct: true },
    { id: 'b', text: '1.6 m/s²', correct: false },
    { id: 'c', text: '', correct: false },
  ],
})

const ready = (over: Partial<EditorQuiz> = {}): EditorQuiz => ({
  ...emptyQuiz(),
  name: 'Free fall',
  grade: 10,
  topicId: 'kinematics',
  subtopicIds: ['kinematics--free-fall'],
  durationMin: 20,
  questions: [single(), emptyQuestion()],
  ...over,
})

describe('toPublishable', () => {
  it('lists every missing setting', () => {
    const r = toPublishable(emptyQuiz())
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.issues.map((i) => i.message)).toEqual(['Give the quiz a name', 'Choose a grade', 'Choose a main topic', 'Choose at least one subtopic', 'Add at least one question'])
  })

  it('drops the untouched trailing question and empty options', () => {
    const r = toPublishable(ready())
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.questions).toHaveLength(1)
    const q = r.data.questions[0]
    expect(q.type === 'single' && q.options.map((o) => o.id)).toEqual(['a', 'b'])
    expect(r.data.totalPoints).toBe(1)
  })

  it('names the question that needs fixing', () => {
    const bad = { ...single(), id: 'q-bad', options: single().options.map((o) => ({ ...o, correct: false })) }
    const r = toPublishable(ready({ questions: [single(), bad] }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.issues).toEqual([{ where: 'q-bad', message: 'Mark exactly one correct option' }])
  })

  it('requires an accepted answer for short questions and at least one correct for multiple', () => {
    const short = { ...emptyQuestion('short'), id: 's', prompt: 'Speed of light?', accepted: ['  '] }
    const multi = { ...single(), id: 'm', type: 'multiple' as const, options: single().options.map((o) => ({ ...o, correct: false })) }
    const r = toPublishable(ready({ questions: [short, multi] }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.issues.map((i) => i.where)).toEqual(['s', 'm'])
  })

  it('turns a numeric tolerance in percent into a relative tolerance that grading uses', () => {
    const short = { ...emptyQuestion('short'), id: 's', prompt: 'c in m/s?', accepted: ['3e8'], numeric: true, tolerancePct: 1 }
    const r = toPublishable(ready({ questions: [short] }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const q = r.data.questions[0]
    expect(q.type === 'short' && q.tolerance).toEqual({ rel: 0.01 })
    expect(gradeQuestion(q, '2.98·10^8').status).toBe('correct')
    expect(gradeQuestion(q, '2.9e8').status).toBe('incorrect')
  })

  it('keeps long-answer guidance for the admin but never sends it to students', () => {
    const long = { ...emptyQuestion('long'), id: 'l', prompt: 'Explain inertia.', guidance: 'Mentions Newton’s first law' }
    const r = toPublishable(ready({ questions: [long] }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(JSON.stringify(r.data.questions)).toContain('Newton')
    expect(JSON.stringify(r.data.questions.map(toPublicQuestion))).not.toContain('Newton')
  })
})

describe('editor round trip and versions', () => {
  it('rebuilds the editor from a published version', () => {
    const r = toPublishable(ready())
    if (!r.ok) throw new Error('expected ok')
    const back = fromQuestions(r.data.questions)
    expect(back[0]).toMatchObject({ id: 'q-g', prompt: 'What is g on Earth?', type: 'single' })
    expect(toPublishable(ready({ questions: back }))).toEqual(r)
  })

  it('gives identical content the same fingerprint, and any change a new one', () => {
    const a = toPublishable(ready())
    const b = toPublishable(ready({ subtopicIds: ['kinematics--free-fall'] }))
    const c = toPublishable(ready({ durationMin: 25 }))
    if (!a.ok || !b.ok || !c.ok) throw new Error('expected ok')
    expect(fingerprint(a.data)).toBe(fingerprint(b.data))
    expect(fingerprint(a.data)).not.toBe(fingerprint(c.data))
  })

  it('treats a fresh question as blank and a written one as not', () => {
    expect(isBlank(emptyQuestion())).toBe(true)
    expect(isBlank({ ...emptyQuestion(), prompt: 'x' })).toBe(false)
  })
})

describe('draft validation', () => {
  it('accepts half-written drafts', () => {
    expect(editorQuizSchema.safeParse(emptyQuiz()).success).toBe(true)
  })

  it('rejects oversized or malformed input', () => {
    expect(editorQuizSchema.safeParse({ ...emptyQuiz(), grade: 13 }).success).toBe(false)
    expect(editorQuizSchema.safeParse({ ...emptyQuiz(), durationMin: 0 }).success).toBe(false)
    expect(editorQuizSchema.safeParse({ ...emptyQuiz(), questions: Array.from({ length: 101 }, () => emptyQuestion()) }).success).toBe(false)
    expect(editorQuizSchema.safeParse({ ...emptyQuiz(), questions: [{ ...emptyQuestion(), prompt: 'x'.repeat(4001) }] }).success).toBe(false)
    expect(editorQuizSchema.safeParse({ ...emptyQuiz(), questions: [{ ...emptyQuestion(), id: '../evil' }] }).success).toBe(false)
  })
})

/* The admin quiz builder's data. One loose "editor" shape that is safe to save as a draft even
   when half-written (switching a question's type keeps its options, like Google Forms), and a
   strict conversion used only when publishing. Pure, so it is unit-tested. */

import { z } from 'zod'
import { questionImageSchema, questionSchema, type Question, type QuestionImage } from './schema'
import { GRADES, type Grade } from './school-year'

export type EditorQuestionType = 'single' | 'multiple' | 'short' | 'long'

export interface EditorOption {
  id: string
  text: string
  correct: boolean
}

export interface EditorQuestion {
  id: string
  type: EditorQuestionType
  prompt: string
  points: number
  options: EditorOption[]
  /** Short answer: every accepted answer. */
  accepted: string[]
  /** Short answer: compare as numbers (decimal comma, units, ×10^n allowed). */
  numeric: boolean
  /** Short answer, numeric: allowed relative error in percent (0 = exact). */
  tolerancePct: number
  /** Long answer: expected answer or marking criteria, shown only to the admin when reviewing. */
  guidance: string
  /** A picture shown under the question text. */
  image?: QuestionImage | null
}

export interface EditorQuiz {
  /** The name students see, e.g. "Lenses: warm-up". Needed to publish. */
  name: string
  grade: Grade | null
  topicId: string
  subtopicIds: string[]
  durationMin: number
  questions: EditorQuestion[]
}

export const QUESTION_TYPES: { value: EditorQuestionType; label: string }[] = [
  { value: 'single', label: 'Single choice' },
  { value: 'multiple', label: 'Multiple choice' },
  { value: 'short', label: 'Short answer' },
  { value: 'long', label: 'Long answer' },
]

let seq = 0
/** Short random id for questions and options (unique within a quiz). */
export function newId(prefix: string): string {
  seq = (seq + 1) % 1_000_000
  return `${prefix}${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function emptyQuestion(type: EditorQuestionType = 'single'): EditorQuestion {
  return {
    id: newId('q'),
    type,
    prompt: '',
    points: 1,
    options: [
      { id: newId('o'), text: '', correct: false },
      { id: newId('o'), text: '', correct: false },
    ],
    accepted: [''],
    numeric: false,
    tolerancePct: 0,
    guidance: '',
  }
}

export function emptyQuiz(): EditorQuiz {
  return { name: '', grade: null, topicId: '', subtopicIds: [], durationMin: 30, questions: [emptyQuestion()] }
}

/** A question nobody has touched: no prompt, no option text, no answers. Dropped when saving. */
export function isBlank(q: EditorQuestion): boolean {
  return !q.image && !q.prompt.trim() && q.options.every((o) => !o.text.trim()) && q.accepted.every((a) => !a.trim()) && !q.guidance.trim()
}

/* ---------- draft validation: shape and size only ---------- */

const text = (max: number) => z.string().max(max)
const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/)

export const editorQuestionSchema = z.object({
  id,
  type: z.enum(['single', 'multiple', 'short', 'long']),
  prompt: text(4000),
  points: z.number().int().min(1).max(100),
  options: z.array(z.object({ id, text: text(500), correct: z.boolean() })).max(12),
  accepted: z.array(text(200)).max(20),
  numeric: z.boolean(),
  tolerancePct: z.number().min(0).max(100),
  guidance: text(4000),
  image: questionImageSchema.nullish(),
})

export const editorQuizSchema = z.object({
  // Drafts saved before quizzes had names have none.
  name: z.string().max(120).default(''),
  grade: z
    .number()
    .int()
    .refine((g): g is Grade => (GRADES as readonly number[]).includes(g))
    .nullable(),
  topicId: z.string().max(120),
  subtopicIds: z.array(z.string().min(1).max(160)).max(30),
  durationMin: z.number().int().min(1).max(600),
  questions: z.array(editorQuestionSchema).max(100),
})

/* ---------- publishing: strict ---------- */

export interface PublishIssue {
  /** "settings", or the id of the question that needs fixing. */
  where: 'settings' | string
  message: string
}

export interface Publishable {
  name: string
  grade: Grade
  topicId: string
  subtopicIds: string[]
  durationMin: number
  questions: Question[]
  totalPoints: number
}

/** Turns the editor state into the exact questions students will get, or lists what's missing. */
export function toPublishable(quiz: EditorQuiz): { ok: true; data: Publishable } | { ok: false; issues: PublishIssue[] } {
  const issues: PublishIssue[] = []
  if (!quiz.name.trim()) issues.push({ where: 'settings', message: 'Give the quiz a name' })
  if (quiz.grade === null) issues.push({ where: 'settings', message: 'Choose a grade' })
  if (!quiz.topicId) issues.push({ where: 'settings', message: 'Choose a main topic' })
  if (!quiz.subtopicIds.length) issues.push({ where: 'settings', message: 'Choose at least one subtopic' })
  if (!(quiz.durationMin >= 1 && quiz.durationMin <= 600)) issues.push({ where: 'settings', message: 'Duration must be 1–600 minutes' })

  const kept = quiz.questions.filter((q) => !isBlank(q))
  if (!kept.length) issues.push({ where: 'settings', message: 'Add at least one question' })

  const questions: Question[] = []
  quiz.questions.forEach((q) => {
    if (isBlank(q)) return
    const candidate = strictQuestion(q)
    const parsed = questionSchema.safeParse(candidate)
    if (parsed.success) questions.push(parsed.data)
    else issues.push({ where: q.id, message: parsed.error.issues[0]?.message ?? 'Check this question' })
  })

  if (issues.length) return { ok: false, issues }
  return {
    ok: true,
    data: {
      name: quiz.name.trim(),
      grade: quiz.grade!,
      topicId: quiz.topicId,
      subtopicIds: quiz.subtopicIds,
      durationMin: quiz.durationMin,
      questions,
      totalPoints: questions.reduce((n, q) => n + q.points, 0),
    },
  }
}

/** Only the fields that matter for the question's type; empty options/answers are dropped. */
function strictQuestion(q: EditorQuestion): unknown {
  const base = { id: q.id, type: q.type, prompt: q.prompt, points: q.points, ...(q.image ? { image: q.image } : {}) }
  switch (q.type) {
    case 'single':
    case 'multiple':
      return { ...base, options: q.options.filter((o) => o.text.trim()).map(({ id, text, correct }) => ({ id, text, correct })) }
    case 'short':
      return {
        ...base,
        accepted: q.accepted.map((a) => a.trim()).filter(Boolean),
        numeric: q.numeric,
        tolerance: q.numeric && q.tolerancePct > 0 ? { rel: q.tolerancePct / 100 } : undefined,
      }
    case 'long':
      return { ...base, guidance: q.guidance }
  }
}

/** Rebuilds the editor state from a published version (used when no draft exists). */
export function fromQuestions(questions: Question[]): EditorQuestion[] {
  return questions.map((q) => {
    const e = emptyQuestion(q.type)
    e.id = q.id
    e.prompt = q.prompt
    e.points = q.points
    e.image = q.image ?? null
    if (q.type === 'single' || q.type === 'multiple') e.options = q.options.map((o) => ({ ...o }))
    if (q.type === 'short') {
      e.accepted = [...q.accepted]
      e.numeric = q.numeric
      e.tolerancePct = q.tolerance?.rel ? Math.round(q.tolerance.rel * 10000) / 100 : 0
    }
    if (q.type === 'long') e.guidance = q.guidance
    return e
  })
}

/** Stable fingerprint of what students would receive, to skip creating identical versions. */
export function fingerprint(p: Publishable): string {
  return JSON.stringify([p.name, p.grade, p.topicId, [...p.subtopicIds].sort(), p.durationMin, p.questions])
}

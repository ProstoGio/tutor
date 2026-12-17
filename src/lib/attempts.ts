/* Quiz attempts: pure rules shared by the server (which decides) and the browser (which draws).

   quizAttempts/{quizId}_{uid}_{round}   one attempt; round = resets so far + 1, so starting twice
                                          (double click, two tabs) can only ever create one document.
     { uid, quizId, quizNumber, version, grade, round, status: "in_progress" | "submitted",
       order[qid] (this student's question order), startedAt, deadline, answers{qid: value}, updatedAt,
       ── after submission ──  submittedAt, endedBy, results{qid}, correct, incorrect, unanswered,
                               pending, pointsAwarded, pointsPossible, scorePct|null, timeSpentSec, day, yearId }
   users/{uid}/quizStatus/{quizId}       { state, attemptId, deadline?, scorePct?, resetCount }
   users/{uid}/years/{yearId}/activity/{attemptId}   the profile's record of a finished attempt

   The deadline is set from the server clock when the attempt starts; the browser only draws it. */

import type { Lang } from './i18n'
import { scoreAttempt } from './grading'
import type { AnswerValue, PublicQuestion, Question, QuestionResult } from './schema'

/** Answers that arrive this long after the deadline (a slow network, the last keystroke) still count. */
export const SAVE_GRACE_MS = 5_000

export const MAX_SHORT_ANSWER = 300
export const MAX_LONG_ANSWER = 10_000

export type Answers = Record<string, AnswerValue>
export type EndedBy = 'submitted' | 'time-up'

export function attemptId(quizId: string, uid: string, round: number): string {
  return `${quizId}_${uid}_${round}`
}

/* ---------- each student's own question order ---------- */

/** A small, well-mixed 32-bit generator seeded from a string (cyrb-style hash into mulberry32). */
function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The question order for one attempt: a Fisher–Yates shuffle seeded by the attempt id, so each
 *  student (and each retake) gets its own order. Saved on the attempt when it starts. */
export function shuffledOrder(ids: string[], seed: string): string[] {
  const out = [...ids]
  const rand = seeded(seed)
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Puts questions in a saved order. Anything the order doesn't name keeps its place at the end, so an
 *  attempt from before shuffling (no order saved) shows the quiz's own order. */
export function inOrder<T extends { id: string }>(items: T[], order: unknown): T[] {
  if (!Array.isArray(order)) return items
  const byId = new Map(items.map((q) => [q.id, q]))
  const seen = new Set<string>()
  const out: T[] = []
  for (const id of order) {
    const q = typeof id === 'string' ? byId.get(id) : undefined
    if (q && !seen.has(id)) {
      seen.add(id)
      out.push(q)
    }
  }
  return [...out, ...items.filter((q) => !seen.has(q.id))]
}

/** Keeps only answers to this quiz's questions, in the right shape: option ids that exist,
 *  text within length limits. Blank answers are dropped. Never trusts the browser's shape. */
export function cleanAnswers(questions: PublicQuestion[], raw: unknown): Answers {
  const out: Answers = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  const given = raw as Record<string, unknown>
  for (const q of questions) {
    if (!Object.hasOwn(given, q.id)) continue
    const v = given[q.id]
    switch (q.type) {
      case 'single':
        if (typeof v === 'string' && q.options.some((o) => o.id === v)) out[q.id] = v
        break
      case 'multiple':
        if (Array.isArray(v)) {
          // Kept in the question's option order, so the stored answer doesn't depend on click order.
          const picked = q.options.filter((o) => v.includes(o.id)).map((o) => o.id)
          if (picked.length) out[q.id] = picked
        }
        break
      case 'short':
        if (typeof v === 'string' && v.trim()) out[q.id] = v.slice(0, MAX_SHORT_ANSWER)
        break
      case 'long':
        if (typeof v === 'string' && v.trim()) out[q.id] = v.slice(0, MAX_LONG_ANSWER)
        break
    }
  }
  return out
}

export function isAnswered(value: AnswerValue | undefined): boolean {
  return Array.isArray(value) ? value.length > 0 : typeof value === 'string' && value.trim().length > 0
}

export function answeredCount(questions: { id: string }[], answers: Answers): number {
  return questions.filter((q) => isAnswered(answers[q.id])).length
}

/** The attempt ends at submission, or at the deadline if time ran out first. */
export function endOf(now: number, deadline: number): { endedAt: number; endedBy: EndedBy } {
  return now >= deadline ? { endedAt: deadline, endedBy: 'time-up' } : { endedAt: now, endedBy: 'submitted' }
}

/** Whether the server still accepts answers for an attempt with this deadline. */
export const acceptsAnswers = (now: number, deadline: number) => now <= deadline + SAVE_GRACE_MS

export interface AttemptOutcome {
  results: Record<string, QuestionResult>
  correct: number
  /** Written answers the tutor gave some, not all, of the points. */
  partial: number
  incorrect: number
  unanswered: number
  pending: number
  pointsAwarded: number
  pointsPossible: number
  /** Percent of the gradable points; null when every answered question awaits review. */
  scorePct: number | null
  status: 'graded' | 'awaiting-review'
}

/** Recounts an attempt from its per-question results. Used at submission and again after marking,
 *  so the numbers can only ever come from the results themselves. */
export function summarize(results: Record<string, QuestionResult>): AttemptOutcome {
  const all = Object.values(results)
  const count = (st: QuestionResult['status']) => all.filter((r) => r.status === st).length
  const pointsAwarded = all.reduce((n, r) => n + r.awarded, 0)
  const pointsPossible = all.reduce((n, r) => n + r.possible, 0)
  const decided = all.filter((r) => r.status !== 'pending').reduce((n, r) => n + r.possible, 0)
  const pending = count('pending')
  return {
    results,
    correct: count('correct'),
    partial: count('partial'),
    incorrect: count('incorrect'),
    unanswered: count('unanswered'),
    pending,
    pointsAwarded,
    pointsPossible,
    scorePct: decided > 0 ? Math.round((pointsAwarded / decided) * 1000) / 10 : null,
    status: pending > 0 ? 'awaiting-review' : 'graded',
  }
}

export function outcome(questions: Question[], answers: Answers): AttemptOutcome {
  return summarize(scoreAttempt(questions, answers).results)
}

/** The status a written answer gets from the points the tutor gave it. */
export function markStatus(awarded: number, possible: number): QuestionResult['status'] {
  return awarded >= possible ? 'correct' : awarded <= 0 ? 'incorrect' : 'partial'
}

/* ---------- what the pages receive ---------- */

export interface QuizHeader {
  id: string
  number: number
  topicName: string
  subtopicNames: string[]
  durationMin: number
  questionCount: number
  totalPoints: number
}

export interface LiveAttempt {
  attemptId: string
  quiz: QuizHeader
  questions: PublicQuestion[]
  answers: Answers
  deadline: string
  serverNow: string
}

/** A question after submission: now the correct answers may be shown. */
export type ReviewQuestion = PublicQuestion & {
  answer: AnswerValue | null
  result: QuestionResult
  /** single / multiple */
  correctOptionIds?: string[]
  /** short */
  accepted?: string[]
  tolerance?: { abs?: number; rel?: number }
}

/** A finished attempt's numbers only: what the student sees. Which answers were right stays with
 *  the tutor, so this never carries questions, answers or answer keys. */
export interface AttemptResult {
  attemptId: string
  quiz: QuizHeader
  outcome: Omit<AttemptOutcome, 'results'>
  startedAt: string
  submittedAt: string
  endedBy: EndedBy
  timeSpentSec: number
}

/** The tutor's view: the numbers plus every question with the student's answer and the correct one. */
export interface AttemptReview extends AttemptResult {
  questions: ReviewQuestion[]
}

export function toReviewQuestion(q: Question, answer: AnswerValue | undefined, result: QuestionResult | undefined): ReviewQuestion {
  const base = {
    id: q.id,
    prompt: q.prompt,
    points: q.points,
    ...(q.image ? { image: q.image } : {}),
    answer: answer ?? null,
    result: result ?? { status: 'unanswered' as const, awarded: 0, possible: q.points },
  }
  switch (q.type) {
    case 'single':
    case 'multiple':
      return {
        ...base,
        type: q.type,
        options: q.options.map(({ id, text }) => ({ id, text })),
        correctOptionIds: q.options.filter((o) => o.correct).map((o) => o.id),
      }
    case 'short':
      return { ...base, type: 'short', numeric: q.numeric, accepted: q.accepted, tolerance: q.tolerance }
    case 'long':
      // The marking guidance is the tutor's, not the student's.
      return { ...base, type: 'long' }
  }
}

/** "12 min 5 s", "45 s", "1 h 3 min". */
export function formatDuration(totalSec: number, lang: Lang = 'en'): string {
  const s = Math.max(0, Math.round(totalSec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const [H, M, S] = lang === 'ka' ? ['სთ', 'წთ', 'წმ'] : ['h', 'min', 's']
  if (h) return m ? `${h} ${H} ${m} ${M}` : `${h} ${H}`
  if (m) return sec ? `${m} ${M} ${sec} ${S}` : `${m} ${M}`
  return `${sec} ${S}`
}

/** "±0.1" / "±2 %" for the review of a numeric answer. */
export function toleranceLabel(t: { abs?: number; rel?: number } | undefined, lang: Lang = 'en'): string | null {
  if (!t) return null
  const parts = [t.abs ? `±${t.abs}` : null, t.rel ? `±${Math.round(t.rel * 1000) / 10}%` : null].filter(Boolean)
  return parts.length ? parts.join(lang === 'ka' ? ' ან ' : ' or ') : null
}

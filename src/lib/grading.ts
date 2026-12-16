/* Authoritative answer evaluation. Runs only on the server against the immutable quiz version.
   Kept free of server imports so it can be unit-tested directly. */

import type { Question, AnswerValue, QuestionResult } from './schema'

/** Normalises free text: unicode compatibility form, trimmed, collapsed whitespace, case-folded,
 *  unicode minus/dashes → "-", and spaces around operators removed ("v = 3 m/s" ≈ "v=3m/s"). */
export function normaliseText(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/[−‒–—]/g, '-')
    .replace(/[×⋅]/g, '*')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*([=+\-*/^(),])\s*/g, '$1')
}

/** Parses a number written the ways students write them: "3,5", "-2.1e3", "1.2·10^3", "1.2x10^-3",
 *  "4 × 10⁵". Units after the number are ignored ("12.5 m/s" → 12.5). Returns null if no number. */
export function parseNumber(input: string): number | null {
  let s = input
    .normalize('NFKC')
    .replace(/[−‒–—]/g, '-')
    .trim()
    .replace(/\s+/g, '')
  // Superscript digits normalise via NFKC; scientific forms "a·10^b", "a*10^b", "ax10^b", "a×10^b".
  s = s.replace(/[·×x*]10\^?\(?(-?\d+)\)?/i, 'e$1')
  // Decimal comma when no dot is present and the comma is not a thousands separator pattern like "1,000,000".
  if (!s.includes('.') && /^-?\d+,\d+/.test(s) && !/^-?\d{1,3}(,\d{3}){2,}/.test(s)) s = s.replace(',', '.')
  const match = s.match(/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i)
  if (!match) return null
  const n = Number(match[0])
  return Number.isFinite(n) ? n : null
}

export function withinTolerance(value: number, expected: number, tolerance: { abs?: number; rel?: number }): boolean {
  const diff = Math.abs(value - expected)
  const abs = tolerance.abs ?? 0
  const rel = (tolerance.rel ?? 0) * Math.abs(expected)
  // Tiny epsilon absorbs float noise when tolerance is 0 (e.g. 0.1 + 0.2).
  return diff <= Math.max(abs, rel, 1e-12 * Math.max(1, Math.abs(expected)))
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))

/** Grades one answer. Long answers are always "pending" for manual review — no grade is invented. */
export function gradeQuestion(q: Question, answer: AnswerValue | undefined): QuestionResult {
  const points = q.points
  const blank = { status: 'incorrect' as const, awarded: 0, possible: points }

  switch (q.type) {
    case 'single': {
      if (typeof answer !== 'string' || !answer) return { ...blank, status: answer ? 'incorrect' : 'unanswered' }
      const correct = q.options.find((o) => o.correct)?.id
      return answer === correct ? { status: 'correct', awarded: points, possible: points } : blank
    }
    case 'multiple': {
      if (!Array.isArray(answer) || answer.length === 0) return { ...blank, status: 'unanswered' }
      const correct = q.options.filter((o) => o.correct).map((o) => o.id)
      return sameSet([...new Set(answer)], correct) ? { status: 'correct', awarded: points, possible: points } : blank
    }
    case 'short': {
      if (typeof answer !== 'string' || !answer.trim()) return { ...blank, status: 'unanswered' }
      if (q.numeric) {
        const value = parseNumber(answer)
        if (value === null) return blank
        const ok = q.accepted.some((a) => {
          const expected = parseNumber(a)
          return expected !== null && withinTolerance(value, expected, q.tolerance ?? {})
        })
        return ok ? { status: 'correct', awarded: points, possible: points } : blank
      }
      const given = normaliseText(answer)
      return q.accepted.some((a) => normaliseText(a) === given) ? { status: 'correct', awarded: points, possible: points } : blank
    }
    case 'long': {
      if (typeof answer !== 'string' || !answer.trim()) return { ...blank, status: 'unanswered' }
      return { status: 'pending', awarded: 0, possible: points }
    }
  }
}

export interface AttemptScore {
  results: Record<string, QuestionResult>
  correct: number
  incorrect: number
  unanswered: number
  pending: number
  awarded: number
  possible: number
  /** Percentage of auto-gradable points earned, 0–100, rounded to one decimal. Pending points are excluded
   *  until reviewed, so the score never counts an ungraded answer as wrong. */
  score: number
}

export function scoreAttempt(questions: Question[], answers: Record<string, AnswerValue | undefined>): AttemptScore {
  const results: Record<string, QuestionResult> = {}
  let correct = 0
  let incorrect = 0
  let unanswered = 0
  let pending = 0
  let awarded = 0
  let possible = 0
  for (const q of questions) {
    const r = gradeQuestion(q, answers[q.id])
    results[q.id] = r
    if (r.status === 'correct') correct++
    else if (r.status === 'incorrect') incorrect++
    else if (r.status === 'unanswered') unanswered++
    else pending++
    awarded += r.awarded
    possible += r.possible
  }
  return { results, correct, incorrect, unanswered, pending, awarded, possible, score: percent(awarded, possible, results) }
}

/** Score over decided (non-pending) points. */
export function percent(awarded: number, possible: number, results: Record<string, QuestionResult>): number {
  const pendingPoints = Object.values(results)
    .filter((r) => r.status === 'pending')
    .reduce((s, r) => s + r.possible, 0)
  const decided = possible - pendingPoints
  if (decided <= 0) return 0
  return Math.round((awarded / decided) * 1000) / 10
}

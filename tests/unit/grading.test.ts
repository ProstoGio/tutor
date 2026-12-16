import { describe, expect, it } from 'vitest'
import { gradeQuestion, normaliseText, parseNumber, scoreAttempt, withinTolerance } from '@/lib/grading'
import { questionSchema, toPublicQuestion, type Question } from '@/lib/schema'

const q = (raw: unknown) => questionSchema.parse(raw) as Question

const single = q({
  id: 'q1',
  type: 'single',
  prompt: 'Unit of force?',
  options: [
    { id: 'a', text: 'Joule', correct: false },
    { id: 'b', text: 'Newton', correct: true },
  ],
})
const multiple = q({
  id: 'q2',
  type: 'multiple',
  prompt: 'Vectors?',
  points: 2,
  options: [
    { id: 'a', text: 'velocity', correct: true },
    { id: 'b', text: 'mass', correct: false },
    { id: 'c', text: 'force', correct: true },
  ],
})
const shortText = q({ id: 'q3', type: 'short', prompt: 'Law name?', accepted: ['Ohm’s law', "Ohm's law"] })
const shortNum = q({ id: 'q4', type: 'short', prompt: 'g?', accepted: ['9.8'], numeric: true, tolerance: { rel: 0.02 } })
const long = q({ id: 'q5', type: 'long', prompt: 'Explain', guidance: 'Mentions inertia' })

describe('normalisation', () => {
  it('ignores case, spacing and dash variants', () => {
    expect(normaliseText('  V  =  I R ')).toBe(normaliseText('v=i r'))
    expect(normaliseText('−5')).toBe('-5')
  })

  it('parses numbers the way students write them', () => {
    expect(parseNumber('3,5')).toBe(3.5)
    expect(parseNumber('-2.1e3')).toBe(-2100)
    expect(parseNumber('1.2·10^3')).toBe(1200)
    expect(parseNumber('1.2x10^-3')).toBeCloseTo(0.0012)
    expect(parseNumber('4 × 10⁵')).toBe(400000)
    expect(parseNumber('12.5 m/s')).toBe(12.5)
    expect(parseNumber('−7')).toBe(-7)
    expect(parseNumber('abc')).toBeNull()
  })

  it('applies absolute and relative tolerance', () => {
    expect(withinTolerance(9.81, 9.8, { abs: 0.05 })).toBe(true)
    expect(withinTolerance(9.9, 9.8, { abs: 0.05 })).toBe(false)
    expect(withinTolerance(0.1 + 0.2, 0.3, {})).toBe(true)
  })
})

describe('gradeQuestion', () => {
  it('grades single choice', () => {
    expect(gradeQuestion(single, 'b').status).toBe('correct')
    expect(gradeQuestion(single, 'a').status).toBe('incorrect')
    expect(gradeQuestion(single, undefined).status).toBe('unanswered')
  })

  it('requires the exact set for multiple choice', () => {
    expect(gradeQuestion(multiple, ['c', 'a'])).toEqual({ status: 'correct', awarded: 2, possible: 2 })
    expect(gradeQuestion(multiple, ['a']).status).toBe('incorrect')
    expect(gradeQuestion(multiple, ['a', 'b', 'c']).status).toBe('incorrect')
    expect(gradeQuestion(multiple, []).status).toBe('unanswered')
  })

  it('compares short text after normalisation', () => {
    expect(gradeQuestion(shortText, "  ohm's   LAW ").status).toBe('correct')
    expect(gradeQuestion(shortText, 'Newton').status).toBe('incorrect')
  })

  it('compares numeric answers with tolerance', () => {
    expect(gradeQuestion(shortNum, '9,81').status).toBe('correct')
    expect(gradeQuestion(shortNum, '9.8 m/s^2').status).toBe('correct')
    expect(gradeQuestion(shortNum, '10.2').status).toBe('incorrect')
    expect(gradeQuestion(shortNum, 'nine').status).toBe('incorrect')
  })

  it('never invents a grade for long answers', () => {
    expect(gradeQuestion(long, 'Because of inertia')).toEqual({ status: 'pending', awarded: 0, possible: 1 })
    expect(gradeQuestion(long, '  ').status).toBe('unanswered')
  })
})

describe('scoreAttempt', () => {
  it('scores over decided points only', () => {
    const s = scoreAttempt([single, multiple, shortNum, long], { q1: 'b', q2: ['a'], q4: '9.8', q5: 'text' })
    expect(s.correct).toBe(2)
    expect(s.incorrect).toBe(1)
    expect(s.pending).toBe(1)
    expect(s.awarded).toBe(2)
    expect(s.possible).toBe(5)
    expect(s.score).toBe(50) // 2 of 4 decided points
  })
})

describe('public questions', () => {
  it('never include answer keys', () => {
    const all = [single, multiple, shortText, shortNum, long].map(toPublicQuestion)
    const text = JSON.stringify(all)
    expect(text).not.toContain('correct')
    expect(text).not.toContain('accepted')
    expect(text).not.toContain('guidance')
    expect(text).not.toContain('tolerance')
  })
})

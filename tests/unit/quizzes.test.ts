import { describe, expect, it } from 'vitest'
import { countQuizzes, filterQuizzes, filtersToQuery, findOrder, formatCountdown, mergeOrder, NO_FILTERS, parseFilters, progress, quizTitle, type QuizListItem, type TopicOption } from '@/lib/quizzes'

const q = (number: number, over: Partial<QuizListItem> = {}): QuizListItem => ({
  id: `q${number}`,
  name: `Quiz ${number}`,
  // A higher number was created later.
  createdAt: `2026-10-${String(number).padStart(2, '0')}T08:00:00.000Z`,
  topicId: 'optics',
  topicName: 'Optics',
  subtopicIds: ['optics--lenses'],
  subtopicNames: ['Lenses'],
  durationMin: 20,
  questionCount: 8,
  totalPoints: 10,
  state: 'not-started',
  deadline: null,
  scorePct: null,
  ...over,
})

const quizzes = [
  q(12),
  q(1, { subtopicIds: ['optics--mirrors'] }),
  q(5, { subtopicIds: ['optics--lenses', 'optics--mirrors'], state: 'completed', scorePct: 80 }),
  q(18, { topicId: 'kinematics', subtopicIds: ['kinematics--graphs'], state: 'in-progress', deadline: '2026-12-17T10:00:00Z' }),
]

const n = (xs: QuizListItem[]) => xs.map((x) => Number(x.id.slice(1)))

describe('quiz order helpers', () => {
  it('puts quizzes dragged in a narrower view back into their slots', () => {
    // Full list a b c d e; the view showed b and d (say, drafts) and the tutor swapped them.
    expect(mergeOrder(['a', 'b', 'c', 'd', 'e'], ['d', 'b'])).toEqual(['a', 'd', 'c', 'b', 'e'])
  })

  it('names old numbered quizzes', () => {
    expect(quizTitle('  ', 5)).toBe('ქვიზი N5')
    expect(quizTitle('Lenses warm-up', 5)).toBe('Lenses warm-up')
    expect(quizTitle(undefined)).toBe('უსახელო ქვიზი')
  })
})

const topics: TopicOption[] = [
  { id: 'optics', name: 'Optics', subtopics: [{ id: 'optics--lenses', name: 'Lenses' }, { id: 'optics--mirrors', name: 'Mirrors' }] },
  { id: 'kinematics', name: 'Kinematics', subtopics: [{ id: 'kinematics--graphs', name: 'Graphs' }] },
]

describe('filterQuizzes', () => {
  it('lists newest first until the tutor sets an order', () => {
    expect(n(filterQuizzes(quizzes, NO_FILTERS))).toEqual([18, 12, 5, 1])
  })

  it('follows the order saved for the filter, new quizzes on top', () => {
    const orders = [
      { grade: null, topicId: null, subtopicIds: [], ids: ['q1', 'q12', 'q5'] },
      { grade: 10, topicId: 'optics', subtopicIds: ['optics--mirrors'], ids: ['q5', 'q1'] },
    ]
    expect(n(filterQuizzes(quizzes, NO_FILTERS, orders, 10))).toEqual([18, 1, 12, 5])
    expect(n(filterQuizzes(quizzes, { ...NO_FILTERS, topicId: 'optics', subtopicIds: ['optics--mirrors'] }, orders, 10))).toEqual([5, 1])
    // Another grade with no order of its own falls back to the all-grades one for the same filter.
    expect(findOrder(orders, 9, null, [])).toEqual(['q1', 'q12', 'q5'])
    expect(findOrder(orders, 9, 'optics', ['optics--mirrors'])).toEqual([])
  })

  it('filters by topic', () => {
    expect(n(filterQuizzes(quizzes, { ...NO_FILTERS, topicId: 'kinematics' }))).toEqual([18])
  })

  it('matches any of several subtopics', () => {
    const f = { ...NO_FILTERS, topicId: 'optics', subtopicIds: ['optics--mirrors'] }
    expect(n(filterQuizzes(quizzes, f))).toEqual([5, 1])
    expect(n(filterQuizzes(quizzes, { ...f, subtopicIds: ['optics--mirrors', 'optics--lenses'] }))).toEqual([12, 5, 1])
  })

  it('filters by status', () => {
    expect(n(filterQuizzes(quizzes, { ...NO_FILTERS, state: 'completed' }))).toEqual([5])
    expect(n(filterQuizzes(quizzes, { ...NO_FILTERS, state: 'in-progress' }))).toEqual([18])
  })
})

describe('counts and progress', () => {
  it('counts per topic and subtopic', () => {
    const c = countQuizzes(quizzes)
    expect(c.topics.get('optics')).toBe(3)
    expect(c.subtopics.get('optics--mirrors')).toBe(2)
  })

  it('summarises progress', () => {
    expect(progress(quizzes)).toEqual({ total: 4, done: 1, active: 1, open: 2 })
  })
})

describe('filters in the URL', () => {
  it('round-trips', () => {
    const f = { topicId: 'optics', subtopicIds: ['optics--lenses', 'optics--mirrors'], state: 'completed' as const }
    const query = filtersToQuery(f)
    expect(parseFilters(Object.fromEntries(new URLSearchParams(query)), topics)).toEqual(f)
    expect(filtersToQuery(NO_FILTERS)).toBe('')
  })

  it('ignores unknown topics, foreign subtopics and bad statuses', () => {
    expect(parseFilters({ topic: 'thermo', status: 'hacked' }, topics)).toEqual(NO_FILTERS)
    expect(parseFilters({ topic: 'optics', sub: 'kinematics--graphs,optics--lenses,optics--lenses' }, topics).subtopicIds).toEqual(['optics--lenses'])
    expect(parseFilters({ sub: 'optics--lenses' }, topics).subtopicIds).toEqual([])
  })
})

describe('formatCountdown', () => {
  it('formats minutes, hours and the end', () => {
    expect(formatCountdown(65_000)).toBe('1:05')
    expect(formatCountdown(3_725_000)).toBe('1:02:05')
    expect(formatCountdown(-5)).toBe('0:00')
    expect(formatCountdown(400)).toBe('0:01')
  })
})

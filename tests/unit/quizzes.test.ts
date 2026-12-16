import { describe, expect, it } from 'vitest'
import { countQuizzes, filterQuizzes, filtersToQuery, formatCountdown, NO_FILTERS, parseFilters, progress, type QuizListItem, type TopicOption } from '@/lib/quizzes'

const q = (number: number, over: Partial<QuizListItem> = {}): QuizListItem => ({
  id: `q${number}`,
  number,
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

const topics: TopicOption[] = [
  { id: 'optics', name: 'Optics', subtopics: [{ id: 'optics--lenses', name: 'Lenses' }, { id: 'optics--mirrors', name: 'Mirrors' }] },
  { id: 'kinematics', name: 'Kinematics', subtopics: [{ id: 'kinematics--graphs', name: 'Graphs' }] },
]

describe('filterQuizzes', () => {
  it('lists by quiz number, gaps and all', () => {
    expect(filterQuizzes(quizzes, NO_FILTERS).map((x) => x.number)).toEqual([1, 5, 12, 18])
  })

  it('filters by topic', () => {
    expect(filterQuizzes(quizzes, { ...NO_FILTERS, topicId: 'kinematics' }).map((x) => x.number)).toEqual([18])
  })

  it('matches any of several subtopics', () => {
    const f = { ...NO_FILTERS, topicId: 'optics', subtopicIds: ['optics--mirrors'] }
    expect(filterQuizzes(quizzes, f).map((x) => x.number)).toEqual([1, 5])
    expect(filterQuizzes(quizzes, { ...f, subtopicIds: ['optics--mirrors', 'optics--lenses'] }).map((x) => x.number)).toEqual([1, 5, 12])
  })

  it('filters by status', () => {
    expect(filterQuizzes(quizzes, { ...NO_FILTERS, state: 'completed' }).map((x) => x.number)).toEqual([5])
    expect(filterQuizzes(quizzes, { ...NO_FILTERS, state: 'in-progress' }).map((x) => x.number)).toEqual([18])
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

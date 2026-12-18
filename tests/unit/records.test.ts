import { Timestamp } from 'firebase-admin/firestore'
import { describe, expect, it } from 'vitest'
import { buildCalendar, countsByDay, summarizeYear } from '@/lib/activity'
import { pickYear, profileYears, DEFAULT_CALENDAR_SETTINGS as S } from '@/lib/school-year'
import { toActivityItem } from '@/lib/server/profile'

const good = {
  quizId: 'q1',
  quizNumber: 12,
  topicName: 'Optics',
  subtopicNames: ['Lenses', 42, 'Mirrors'],
  day: '2026-10-14',
  submittedAt: Timestamp.fromDate(new Date('2026-10-14T08:30:00Z')),
  status: 'graded',
  endedBy: 'time-up',
  questionCount: 5,
  correct: 4,
  incorrect: 1,
  unanswered: 0,
  pending: 0,
  pointsAwarded: 4,
  pointsPossible: 5,
  scorePct: 80,
  timeSpentSec: 610,
}

describe('reading stored activity records', () => {
  it('parses a well-formed record', () => {
    const a = toActivityItem('att1', good)!
    expect(a).toMatchObject({ attemptId: 'att1', quizName: 'ქვიზი N12', endedBy: 'time-up', scorePct: 80, submittedAt: '2026-10-14T08:30:00.000Z' })
    expect(a.subtopicNames).toEqual(['Lenses', 'Mirrors'])
  })

  it('skips records without a real calendar day', () => {
    for (const day of [undefined, '', '14-10-2026', '2026-13-01', '2026-02-30', 20261014]) {
      expect(toActivityItem('x', { ...good, day })).toBeNull()
    }
  })

  it('never trusts odd numbers: negatives and junk become 0, scores stay within 0–100', () => {
    const a = toActivityItem('x', { ...good, correct: -3, incorrect: 'many', timeSpentSec: NaN, scorePct: 140 })!
    expect(a).toMatchObject({ correct: 0, incorrect: 0, timeSpentSec: 0, scorePct: 100 })
    expect(toActivityItem('x', { ...good, scorePct: -5 })!.scorePct).toBe(0)
    expect(toActivityItem('x', { ...good, scorePct: null })!.scorePct).toBeNull()
  })

  it('defaults unknown status values to the safe ones', () => {
    const a = toActivityItem('x', { ...good, status: 'hacked', endedBy: 'whatever', topicName: '' })!
    expect(a).toMatchObject({ status: 'graded', endedBy: 'submitted', topicName: 'Untitled topic' })
  })
})

describe('which school years a student can browse', () => {
  it('runs from the join year to the current one', () => {
    expect(profileYears('2024-2025', '2026-2027')).toEqual(['2024-2025', '2025-2026', '2026-2027'])
  })

  it('falls back to the current year for missing, malformed or future join years', () => {
    for (const joined of [undefined, '', '2024-2026', 'abc', '2030-2031']) {
      expect(profileYears(joined, '2026-2027')).toEqual(['2026-2027'])
    }
  })

  it('only shows a ?year= that belongs to the student', () => {
    const years = ['2025-2026', '2026-2027']
    expect(pickYear(years, '2025-2026', '2026-2027')).toBe('2025-2026')
    for (const asked of [undefined, '2019-2020', '2027-2028', ['2025-2026'], '../admin']) {
      expect(pickYear(years, asked, '2026-2027')).toBe('2026-2027')
    }
  })
})

describe('calendar edge cases', () => {
  it('handles a leap school year (Feb 29) with 366 squares', () => {
    const blocks = buildCalendar('2027-2028', S, new Map(), '2027-09-01')
    const days = blocks.flatMap((b) => b.cells.map((c) => c.day))
    expect(days).toHaveLength(366)
    expect(days).toContain('2028-02-29')
    expect(new Set(days).size).toBe(366)
  })

  it('never puts two days in the same square', () => {
    for (const block of buildCalendar('2026-2027', S, new Map(), '2026-09-01')) {
      const slots = block.cells.map((c) => `${c.col}:${c.row}`)
      expect(new Set(slots).size).toBe(slots.length)
      expect(Math.max(...block.cells.map((c) => c.row))).toBeLessThanOrEqual(6)
    }
  })

  it('handles a summer break that wraps the new year', () => {
    const blocks = buildCalendar('2026-2027', { summerStart: '12-20', summerEnd: '01-10', semesterTwoStart: '02-01' }, new Map(), '2026-09-01')
    const cell = (d: string) => blocks.flatMap((b) => b.cells).find((c) => c.day === d)!
    expect(cell('2026-12-25').summer).toBe(true)
    expect(cell('2027-01-05').summer).toBe(true)
    expect(cell('2027-01-11').summer).toBe(false)
  })

  it('still shows activity that happened during the summer break', () => {
    const counts = countsByDay([{ day: '2027-07-10' } as never])
    const cell = buildCalendar('2026-2027', S, counts, '2027-08-01').flatMap((b) => b.cells).find((c) => c.day === '2027-07-10')!
    expect(cell).toMatchObject({ summer: true, count: 1, level: 1 })
  })

  it('ignores activity dated outside the school year', () => {
    const counts = countsByDay([{ day: '2026-08-31' } as never, { day: '2027-09-01' } as never])
    const cells = buildCalendar('2026-2027', S, counts, '2026-09-01').flatMap((b) => b.cells)
    expect(cells.every((c) => c.count === 0)).toBe(true)
  })

  it('counts the whole year once it is over', () => {
    const s = summarizeYear('2025-2026', [], S, '2026-12-17')
    expect(s.weeksSoFar).toBeGreaterThanOrEqual(40)
    expect(s.weeksSoFar).toBeLessThanOrEqual(42)
  })
})

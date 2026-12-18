import { describe, expect, it } from 'vitest'
import { activityLevel, buildCalendar, countsByDay, formatDayLong, formatDuration, summarizeYear, type ActivityItem } from '@/lib/activity'
import { DEFAULT_CALENDAR_SETTINGS as S } from '@/lib/school-year'

const item = (day: string, over: Partial<ActivityItem> = {}): ActivityItem => ({
  attemptId: `${day}-${Math.random()}`,
  quizId: 'q',
  quizName: 'Free fall',
  topicName: 'Kinematics',
  subtopicNames: [],
  day,
  submittedAt: `${day}T10:00:00Z`,
  status: 'graded',
  endedBy: 'submitted',
  questionCount: 4,
  correct: 3,
  partial: 0,
  incorrect: 1,
  unanswered: 0,
  pending: 0,
  pointsAwarded: 3,
  pointsPossible: 4,
  scorePct: 75,
  timeSpentSec: 600,
  ...over,
})

describe('activityLevel', () => {
  it('maps counts to four shades', () => {
    expect([0, 1, 2, 3, 9].map(activityLevel)).toEqual([0, 1, 2, 3, 3])
  })
})

describe('buildCalendar', () => {
  const blocks = buildCalendar('2026-2027', S, countsByDay([item('2026-10-14'), item('2026-10-14')]), '2026-12-17')

  it('splits the year into two semesters at Jan 1 covering every day once', () => {
    expect(blocks.map((b) => b.semester)).toEqual([1, 2])
    expect(blocks[0].cells[0].day).toBe('2026-09-01')
    expect(blocks[0].cells.at(-1)!.day).toBe('2026-12-31')
    expect(blocks[1].cells[0].day).toBe('2027-01-01')
    expect(blocks[1].cells.at(-1)!.day).toBe('2027-08-31')
    expect(blocks[0].cells.length + blocks[1].cells.length).toBe(365)
  })

  it('places days on Monday-first rows', () => {
    // 1 Sep 2026 is a Tuesday; 1 Jan 2027 is a Friday.
    expect(blocks[0].cells[0]).toMatchObject({ row: 1, col: 0 })
    expect(blocks[1].cells[0]).toMatchObject({ row: 4, col: 0 })
  })

  it('marks counts, summer, today and future days', () => {
    const find = (d: string) => blocks.flatMap((b) => b.cells).find((c) => c.day === d)!
    expect(find('2026-10-14')).toMatchObject({ count: 2, level: 2 })
    expect(find('2027-06-15').summer).toBe(true)
    expect(find('2027-06-14').summer).toBe(false)
    expect(find('2026-12-17')).toMatchObject({ today: true, future: false })
    expect(find('2026-12-18').future).toBe(true)
  })

  it('labels months without collisions', () => {
    for (const b of blocks) {
      const cols = b.months.map((m) => m.col)
      cols.slice(1).forEach((c, i) => expect(c - cols[i]).toBeGreaterThanOrEqual(3))
    }
    expect(blocks[0].months.map((m) => m.label)).toEqual(['Sep', 'Oct', 'Nov', 'Dec'])
  })

  it('follows a configured semester start and summer', () => {
    const custom = buildCalendar('2026-2027', { summerStart: '06-01', summerEnd: '08-31', semesterTwoStart: '02-01' }, new Map(), '2026-09-01')
    expect(custom[1].cells[0].day).toBe('2027-02-01')
    expect(custom[1].cells.find((c) => c.day === '2027-06-01')!.summer).toBe(true)
  })
})

describe('summarizeYear', () => {
  const items = [
    item('2026-10-14'),
    item('2026-10-15', { scorePct: 100, correct: 4, incorrect: 0, pointsAwarded: 4, topicName: 'Optics' }),
    item('2026-10-16', { status: 'awaiting-review', scorePct: null, correct: 2, incorrect: 0, pending: 2, pointsAwarded: 2 }),
    item('2026-11-02', { scorePct: 50, correct: 2, incorrect: 2, pointsAwarded: 2 }),
  ]
  const s = summarizeYear('2026-2027', items, S, '2026-12-17')

  it('totals only real records', () => {
    expect(s.completed).toBe(4)
    expect(s.correct).toBe(11)
    expect(s.incorrect).toBe(3)
    expect(s.pending).toBe(2)
    expect(s.rating).toBe(11)
    expect(s.timeSpentSec).toBe(2400)
  })

  it('averages scores, skipping attempts that are only awaiting review', () => {
    expect(s.avgScore).toBe(75)
    expect(s.bestScore).toBe(100)
  })

  it('measures frequency', () => {
    expect(s.activeDays).toBe(4)
    expect(s.longestStreak).toBe(3)
    expect(s.activeWeeks).toBe(2)
    expect(s.weeksSoFar).toBeGreaterThan(15)
  })

  it('buckets by month Sep → Aug and marks whole-summer months', () => {
    expect(s.months.map((m) => m.label)).toEqual(['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'])
    expect(s.months[1].count).toBe(3)
    expect(s.months.filter((m) => m.summer).map((m) => m.label)).toEqual(['Jul', 'Aug'])
  })

  it('groups topics by frequency', () => {
    expect(s.topics[0]).toMatchObject({ name: 'Kinematics', count: 3 })
    expect(s.topics[1]).toMatchObject({ name: 'Optics', count: 1, avgScore: 100 })
  })

  it('is empty-safe', () => {
    const e = summarizeYear('2026-2027', [], S, '2026-12-17')
    expect(e).toMatchObject({ completed: 0, avgScore: null, bestScore: null, longestStreak: 0 })
  })
})

describe('formatting', () => {
  it('formats zone-less days without shifting them', () => {
    expect(formatDayLong('2026-09-01')).toBe('Tue 1 Sep 2026')
    expect(formatDayLong('2027-08-31')).toBe('Tue 31 Aug 2027')
  })

  it('formats durations', () => {
    expect(formatDuration(45)).toBe('45 s')
    expect(formatDuration(600)).toBe('10 min')
    expect(formatDuration(3720)).toBe('1 h 2 min')
  })
})

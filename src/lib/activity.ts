/* Activity and statistics for one student's school year. Pure functions, shared by the server
   (which reads the records) and the browser (which draws the calendar and charts).

   Source of truth: users/{uid}/years/{yearId}/activity/{attemptId}, one document per finished
   quiz attempt, written by the server in the same transaction that grades the attempt.
   Nothing here trusts numbers a browser sent; it only summarises server-written records. */

import {
  addDays,
  daysOfSchoolYear,
  isSummer,
  schoolYearStart,
  semesterOf,
  weekdayMon0,
  type CalendarSettings,
  type DayKey,
  type SchoolYearId,
} from './school-year'

export type ActivityStatus = 'graded' | 'awaiting-review'
export type EndedBy = 'submitted' | 'time-up'

export interface ActivityItem {
  attemptId: string
  quizId: string
  quizNumber: number
  topicName: string
  subtopicNames: string[]
  /** Tbilisi calendar day the attempt was finished. */
  day: DayKey
  submittedAt: string // ISO
  status: ActivityStatus
  endedBy: EndedBy
  questionCount: number
  correct: number
  /** Written answers the tutor gave part of the points. */
  partial: number
  incorrect: number
  unanswered: number
  /** Long answers waiting for the tutor's marking. */
  pending: number
  pointsAwarded: number
  pointsPossible: number
  /** Percent of the gradable points earned (pending questions excluded); null when nothing is gradable yet. */
  scorePct: number | null
  timeSpentSec: number
}

/* ---------- calendar ---------- */

export type CalendarLevel = 0 | 1 | 2 | 3

/** Shade of green: none · light (1) · medium (2) · dark (3 or more). */
export function activityLevel(count: number): CalendarLevel {
  if (count <= 0) return 0
  if (count === 1) return 1
  if (count === 2) return 2
  return 3
}

export interface CalendarCell {
  day: DayKey
  /** Column inside its semester block, and row 0 = Monday … 6 = Sunday. */
  col: number
  row: number
  count: number
  level: CalendarLevel
  summer: boolean
  future: boolean
  today: boolean
}

export interface CalendarBlock {
  semester: 1 | 2
  columns: number
  cells: CalendarCell[]
  /** Month labels placed on the column holding that month's first day (or first visible day). */
  months: { col: number; label: string }[]
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function countsByDay(items: ActivityItem[]): Map<DayKey, number> {
  const out = new Map<DayKey, number>()
  for (const it of items) out.set(it.day, (out.get(it.day) ?? 0) + 1)
  return out
}

/** The school year as two blocks of week columns (Mon–Sun rows), split where semester two begins. */
export function buildCalendar(
  yearId: SchoolYearId,
  settings: CalendarSettings,
  counts: Map<DayKey, number>,
  today: DayKey,
): CalendarBlock[] {
  const days = daysOfSchoolYear(yearId)
  const blocks: CalendarBlock[] = []
  for (const semester of [1, 2] as const) {
    const own = days.filter((d) => semesterOf(d, settings) === semester)
    if (own.length === 0) continue
    const lead = weekdayMon0(own[0])
    const cells: CalendarCell[] = own.map((day, i) => {
      const slot = i + lead
      const count = counts.get(day) ?? 0
      return {
        day,
        col: Math.floor(slot / 7),
        row: slot % 7,
        count,
        level: activityLevel(count),
        summer: isSummer(day, settings),
        future: day > today,
        today: day === today,
      }
    })
    const months: CalendarBlock['months'] = []
    for (const c of cells) {
      if (c.day.endsWith('-01') || c === cells[0]) {
        const label = MONTHS[Number(c.day.slice(5, 7)) - 1]
        // A month starting late in a week gets the next column, so labels never collide.
        const col = c.row > 3 && c !== cells[0] ? c.col + 1 : c.col
        if (!months.length || col - months[months.length - 1].col >= 3) months.push({ col, label })
      }
    }
    blocks.push({ semester, columns: cells[cells.length - 1].col + 1, cells, months })
  }
  return blocks
}

/* ---------- statistics ---------- */

export interface MonthBar {
  key: string // "2026-09"
  label: string // "Sep"
  count: number
  summer: boolean
}

export interface TopicRow {
  name: string
  count: number
  avgScore: number | null
}

export interface YearSummary {
  completed: number
  questions: number
  correct: number
  partial: number
  incorrect: number
  unanswered: number
  pending: number
  /** Rating: points earned in this school year. */
  rating: number
  pointsPossible: number
  avgScore: number | null
  bestScore: number | null
  timeSpentSec: number
  activeDays: number
  activeWeeks: number
  /** School weeks (outside summer) up to today, or the whole year once it is over. */
  weeksSoFar: number
  longestStreak: number
  months: MonthBar[]
  topics: TopicRow[]
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/** Monday of the week containing a day. */
const weekOf = (day: DayKey) => addDays(day, -weekdayMon0(day))

export function summarizeYear(
  yearId: SchoolYearId,
  items: ActivityItem[],
  settings: CalendarSettings,
  today: DayKey,
): YearSummary {
  const scores = items.map((i) => i.scorePct).filter((s): s is number => s !== null)
  const sum = (f: (i: ActivityItem) => number) => items.reduce((a, i) => a + f(i), 0)
  const activeDaySet = new Set(items.map((i) => i.day))

  let longestStreak = 0
  let run = 0
  const days = daysOfSchoolYear(yearId)
  for (const d of days) {
    run = activeDaySet.has(d) ? run + 1 : 0
    longestStreak = Math.max(longestStreak, run)
  }

  const schoolWeeks = new Set<DayKey>()
  for (const d of days) if (d <= today && !isSummer(d, settings)) schoolWeeks.add(weekOf(d))
  const activeWeeks = new Set([...activeDaySet].map(weekOf))

  const start = schoolYearStart(yearId)
  const months: MonthBar[] = []
  for (let k = 0; k < 12; k++) {
    const m = ((8 + k) % 12) + 1
    const y = m >= 9 ? start : start + 1
    const key = `${y}-${String(m).padStart(2, '0')}`
    // A month counts as summer when its whole span is inside the break (e.g. July, August).
    const first = `${key}-01`
    const last = addDays(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`, -1)
    months.push({
      key,
      label: MONTHS[m - 1],
      count: items.filter((i) => i.day.startsWith(key)).length,
      summer: isSummer(first, settings) && isSummer(last, settings),
    })
  }

  const byTopic = new Map<string, ActivityItem[]>()
  for (const it of items) byTopic.set(it.topicName, [...(byTopic.get(it.topicName) ?? []), it])
  const topics = [...byTopic.entries()]
    .map(([name, list]) => ({
      name,
      count: list.length,
      avgScore: mean(list.map((i) => i.scorePct).filter((s): s is number => s !== null)),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))

  return {
    completed: items.length,
    questions: sum((i) => i.questionCount),
    correct: sum((i) => i.correct),
    partial: sum((i) => i.partial),
    incorrect: sum((i) => i.incorrect),
    unanswered: sum((i) => i.unanswered),
    pending: sum((i) => i.pending),
    rating: sum((i) => i.pointsAwarded),
    pointsPossible: sum((i) => i.pointsPossible),
    avgScore: mean(scores),
    bestScore: scores.length ? Math.max(...scores) : null,
    timeSpentSec: sum((i) => i.timeSpentSec),
    activeDays: activeDaySet.size,
    activeWeeks: activeWeeks.size,
    weeksSoFar: schoolWeeks.size,
    longestStreak,
    months,
    topics,
  }
}

/* ---------- formatting ----------
   Written by hand rather than with Intl so the server and every browser produce identical text
   (ICU versions differ: "Sep" vs "Sept", commas), which keeps hydration exact. Day keys are
   zone-less dates, so no time zone is involved. */

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function formatDayLong(day: DayKey): string {
  const [y, m, d] = day.split('-').map(Number)
  return `${WEEKDAY_NAMES[weekdayMon0(day)]} ${d} ${MONTHS[m - 1]} ${y}`
}

export function formatDayShort(day: DayKey): string {
  const [, m, d] = day.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]}`
}

/** "06-15" → "15 Jun". */
export function formatMonthDay(md: string): string {
  const [m, d] = md.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]}`
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h) return `${h} h ${m} min`
  if (m) return `${m} min`
  return `${s} s`
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

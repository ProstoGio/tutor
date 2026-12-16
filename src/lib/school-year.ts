/* School-year date logic. Every decision uses the Asia/Tbilisi calendar date, never the
   device or server clock's local zone. A school year runs Sep 1 → Aug 31 and is named
   "2026-2027". Calendar days are plain "YYYY-MM-DD" strings (no time, no zone). */

export const TIMEZONE = 'Asia/Tbilisi'

export type DayKey = string // "YYYY-MM-DD"
export type MonthDay = string // "MM-DD"
export type SchoolYearId = string // "2026-2027"

export interface CalendarSettings {
  /** First and last day (inclusive) of the summer break, e.g. "06-15" → "08-31". */
  summerStart: MonthDay
  summerEnd: MonthDay
  /** First day of the second semester, e.g. "01-01". */
  semesterTwoStart: MonthDay
}

export const DEFAULT_CALENDAR_SETTINGS: CalendarSettings = {
  summerStart: '06-15',
  summerEnd: '08-31',
  semesterTwoStart: '01-01',
}

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** The calendar date in Tbilisi at the given instant. */
export function tbilisiDay(at: Date = new Date()): DayKey {
  return dayFormatter.format(at) // en-CA formats as YYYY-MM-DD
}

export function parseDay(day: DayKey): { y: number; m: number; d: number } {
  const [y, m, d] = day.split('-').map(Number)
  return { y, m, d }
}

/** The school year containing a calendar day. Sep–Dec belong to the year that starts then. */
export function schoolYearOf(day: DayKey): SchoolYearId {
  const { y, m } = parseDay(day)
  const start = m >= 9 ? y : y - 1
  return `${start}-${start + 1}`
}

export function currentSchoolYear(at: Date = new Date()): SchoolYearId {
  return schoolYearOf(tbilisiDay(at))
}

export function schoolYearStart(id: SchoolYearId): number {
  const start = Number(id.slice(0, 4))
  if (!isSchoolYearId(id)) throw new Error(`Invalid school year: ${id}`)
  return start
}

export function isSchoolYearId(id: unknown): id is SchoolYearId {
  if (typeof id !== 'string' || !/^\d{4}-\d{4}$/.test(id)) return false
  return Number(id.slice(5)) === Number(id.slice(0, 4)) + 1
}

export function nextSchoolYear(id: SchoolYearId): SchoolYearId {
  const s = schoolYearStart(id) + 1
  return `${s}-${s + 1}`
}

export function previousSchoolYear(id: SchoolYearId): SchoolYearId {
  const s = schoolYearStart(id) - 1
  return `${s}-${s + 1}`
}

/** Human label with an en dash: "2026–2027". */
export function schoolYearLabel(id: SchoolYearId): string {
  return id.replace('-', '–')
}

const pad = (n: number) => String(n).padStart(2, '0')

function toUtcDate(day: DayKey): Date {
  const { y, m, d } = parseDay(day)
  return new Date(Date.UTC(y, m - 1, d))
}

function fromUtcDate(date: Date): DayKey {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

export function addDays(day: DayKey, n: number): DayKey {
  const date = toUtcDate(day)
  date.setUTCDate(date.getUTCDate() + n)
  return fromUtcDate(date)
}

/** 0 = Monday … 6 = Sunday (Georgian weeks start on Monday). */
export function weekdayMon0(day: DayKey): number {
  return (toUtcDate(day).getUTCDay() + 6) % 7
}

/** Every day of a school year, Sep 1 → Aug 31 inclusive. */
export function daysOfSchoolYear(id: SchoolYearId): DayKey[] {
  const s = schoolYearStart(id)
  const days: DayKey[] = []
  for (let day = `${s}-09-01`; day <= `${s + 1}-08-31`; day = addDays(day, 1)) days.push(day)
  return days
}

/** Month-day of a day key, for comparisons against settings ("MM-DD"). */
const monthDay = (day: DayKey): MonthDay => day.slice(5)

/** True if the day falls in the configured summer break. Handles ranges that wrap the new year. */
export function isSummer(day: DayKey, settings: CalendarSettings): boolean {
  const md = monthDay(day)
  const { summerStart: a, summerEnd: b } = settings
  return a <= b ? md >= a && md <= b : md >= a || md <= b
}

/** 1 for the first semester (from Sep 1), 2 from `semesterTwoStart` onward. */
export function semesterOf(day: DayKey, settings: CalendarSettings): 1 | 2 {
  const id = schoolYearOf(day)
  const s = schoolYearStart(id)
  const md = settings.semesterTwoStart
  // Semester two starts in the calendar year that contains that month-day within this school year.
  const startYear = md >= '09-01' ? s : s + 1
  return day >= `${startYear}-${md}` ? 2 : 1
}

export function isValidMonthDay(md: unknown): md is MonthDay {
  if (typeof md !== 'string' || !/^\d{2}-\d{2}$/.test(md)) return false
  const [m, d] = md.split('-').map(Number)
  if (m < 1 || m > 12 || d < 1) return false
  const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
  return d <= max
}

/** The school years a student can browse: from the year they joined up to the current one. */
export function schoolYearRange(from: SchoolYearId, to: SchoolYearId): SchoolYearId[] {
  const out: SchoolYearId[] = []
  for (let s = schoolYearStart(from); s <= schoolYearStart(to); s++) out.push(`${s}-${s + 1}`)
  return out
}

/** The years shown in a student's year switcher: from the year they joined up to the current one.
 *  A missing or future join year (bad data, clock skew) falls back to the current year alone. */
export function profileYears(joinedYearId: unknown, current: SchoolYearId): SchoolYearId[] {
  const first = isSchoolYearId(joinedYearId) && schoolYearStart(joinedYearId) <= schoolYearStart(current) ? joinedYearId : current
  return schoolYearRange(first, current)
}

/** The year to display for a ?year= value: only one of the student's own years, otherwise the current one. */
export function pickYear(years: SchoolYearId[], asked: unknown, current: SchoolYearId): SchoolYearId {
  return typeof asked === 'string' && years.includes(asked) ? asked : current
}

/* ---------- grade progression ---------- */

export const GRADES = [7, 8, 9, 10, 11, 12] as const
export type Grade = (typeof GRADES)[number]

export const isGrade = (g: unknown): g is Grade => typeof g === 'number' && (GRADES as readonly number[]).includes(g)

export type StudentStatus = 'active' | 'awaiting-12-decision' | 'not-continuing' | 'graduated'

export interface RolloverOutcome {
  grade: Grade
  status: StudentStatus
  /** True when the student must be asked whether they continue into 12th grade. */
  askAboutTwelfth: boolean
}

/** What a student's grade/status becomes when a new school year begins.
 *  7–10 move up automatically. 11 never moves to 12 automatically (12th grade is optional in Georgia):
 *  the student is asked, and only an admin-approved request promotes them. 12 graduates. */
export function rolloverOutcome(grade: Grade, status: StudentStatus): RolloverOutcome {
  if (status === 'graduated' || status === 'not-continuing') return { grade, status, askAboutTwelfth: false }
  if (grade <= 10) return { grade: (grade + 1) as Grade, status: 'active', askAboutTwelfth: false }
  if (grade === 11) return { grade: 11, status: 'awaiting-12-decision', askAboutTwelfth: true }
  return { grade: 12, status: 'graduated', askAboutTwelfth: false }
}

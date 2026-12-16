import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CALENDAR_SETTINGS as S,
  currentSchoolYear,
  daysOfSchoolYear,
  isSchoolYearId,
  isSummer,
  isValidMonthDay,
  rolloverOutcome,
  schoolYearOf,
  schoolYearRange,
  semesterOf,
  tbilisiDay,
  weekdayMon0,
} from '@/lib/school-year'

describe('Tbilisi calendar date', () => {
  it('uses Asia/Tbilisi (UTC+4), not UTC', () => {
    // 21:30 UTC on Aug 31 is already 01:30 on Sep 1 in Tbilisi.
    expect(tbilisiDay(new Date('2026-08-31T21:30:00Z'))).toBe('2026-09-01')
    expect(tbilisiDay(new Date('2026-08-31T19:59:00Z'))).toBe('2026-08-31')
  })

  it('switches school year exactly at Tbilisi midnight on Sep 1', () => {
    expect(currentSchoolYear(new Date('2026-08-31T19:59:59Z'))).toBe('2025-2026')
    expect(currentSchoolYear(new Date('2026-08-31T20:00:00Z'))).toBe('2026-2027')
  })
})

describe('school year ids', () => {
  it('maps days to the right year', () => {
    expect(schoolYearOf('2026-09-01')).toBe('2026-2027')
    expect(schoolYearOf('2026-12-31')).toBe('2026-2027')
    expect(schoolYearOf('2027-01-01')).toBe('2026-2027')
    expect(schoolYearOf('2027-08-31')).toBe('2026-2027')
    expect(schoolYearOf('2026-08-31')).toBe('2025-2026')
  })

  it('validates ids', () => {
    expect(isSchoolYearId('2026-2027')).toBe(true)
    expect(isSchoolYearId('2026-2028')).toBe(false)
    expect(isSchoolYearId('2026/2027')).toBe(false)
  })

  it('lists every day of a year including leap days', () => {
    const days = daysOfSchoolYear('2027-2028') // contains Feb 29 2028
    expect(days[0]).toBe('2027-09-01')
    expect(days.at(-1)).toBe('2028-08-31')
    expect(days).toContain('2028-02-29')
    expect(days).toHaveLength(366)
    expect(daysOfSchoolYear('2026-2027')).toHaveLength(365)
  })

  it('ranges years inclusively', () => {
    expect(schoolYearRange('2025-2026', '2027-2028')).toEqual(['2025-2026', '2026-2027', '2027-2028'])
  })

  it('computes Monday-first weekdays', () => {
    expect(weekdayMon0('2026-09-01')).toBe(1) // Tuesday
    expect(weekdayMon0('2026-09-07')).toBe(0) // Monday
  })
})

describe('summer and semesters', () => {
  it('marks Jun 15 – Aug 31 as summer by default', () => {
    expect(isSummer('2027-06-14', S)).toBe(false)
    expect(isSummer('2027-06-15', S)).toBe(true)
    expect(isSummer('2027-08-31', S)).toBe(true)
    expect(isSummer('2026-09-01', S)).toBe(false)
  })

  it('supports a custom summer range', () => {
    const custom = { ...S, summerStart: '06-01', summerEnd: '09-10' }
    expect(isSummer('2026-09-05', custom)).toBe(true)
    expect(isSummer('2026-09-11', custom)).toBe(false)
  })

  it('splits semesters at the configured date', () => {
    expect(semesterOf('2026-12-31', S)).toBe(1)
    expect(semesterOf('2027-01-01', S)).toBe(2)
    expect(semesterOf('2027-05-01', S)).toBe(2)
    const feb = { ...S, semesterTwoStart: '02-01' }
    expect(semesterOf('2027-01-15', feb)).toBe(1)
    expect(semesterOf('2027-02-01', feb)).toBe(2)
  })

  it('validates month-days', () => {
    expect(isValidMonthDay('02-29')).toBe(true)
    expect(isValidMonthDay('02-30')).toBe(false)
    expect(isValidMonthDay('13-01')).toBe(false)
    expect(isValidMonthDay('6-15')).toBe(false)
  })
})

describe('grade rollover', () => {
  it('moves 7–10 up automatically', () => {
    expect(rolloverOutcome(7, 'active')).toEqual({ grade: 8, status: 'active', askAboutTwelfth: false })
    expect(rolloverOutcome(10, 'active')).toEqual({ grade: 11, status: 'active', askAboutTwelfth: false })
  })

  it('never moves 11 → 12 automatically', () => {
    expect(rolloverOutcome(11, 'active')).toEqual({ grade: 11, status: 'awaiting-12-decision', askAboutTwelfth: true })
  })

  it('graduates 12th graders and leaves finished students alone', () => {
    expect(rolloverOutcome(12, 'active').status).toBe('graduated')
    expect(rolloverOutcome(11, 'not-continuing')).toEqual({ grade: 11, status: 'not-continuing', askAboutTwelfth: false })
    expect(rolloverOutcome(12, 'graduated').grade).toBe(12)
  })
})

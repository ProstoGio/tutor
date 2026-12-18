import 'server-only'
import { Timestamp } from 'firebase-admin/firestore'
import { db } from './firebase'
import { quizTitle } from '../quizzes'
import type { ActivityItem, ActivityStatus, EndedBy } from '../activity'
import {
  DEFAULT_CALENDAR_SETTINGS,
  isGrade,
  isValidMonthDay,
  type CalendarSettings,
  type Grade,
  type SchoolYearId,
} from '../school-year'

/* Reads for the profile page. Everything comes from server-written records:
   appSettings/global                               summer break + semester split
   users/{uid}/years/{yearId}                        the grade the student was in that year
   users/{uid}/years/{yearId}/activity/{attemptId}   one summary per finished quiz attempt */

/** Upper bound per year: a student finishing two quizzes every day of the year stays well below it. */
const MAX_ACTIVITY = 800

export async function readCalendarSettings(): Promise<CalendarSettings> {
  const d = (await db().doc('appSettings/global').get()).data() ?? {}
  return {
    summerStart: isValidMonthDay(d.summerStart) ? d.summerStart : DEFAULT_CALENDAR_SETTINGS.summerStart,
    summerEnd: isValidMonthDay(d.summerEnd) ? d.summerEnd : DEFAULT_CALENDAR_SETTINGS.summerEnd,
    semesterTwoStart: isValidMonthDay(d.semesterTwoStart) ? d.semesterTwoStart : DEFAULT_CALENDAR_SETTINGS.semesterTwoStart,
  }
}

/** Counts are never negative; anything else (missing, NaN, text) reads as 0. */
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0)
const str = (v: unknown) => (typeof v === 'string' ? v : '')

/** Turns a stored activity document into the shape the page draws. Malformed records are skipped, not guessed at. */
export function toActivityItem(id: string, d: FirebaseFirestore.DocumentData): ActivityItem | null {
  const day = str(d.day)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isValidMonthDay(day.slice(5))) return null
  const submittedAt = d.submittedAt instanceof Timestamp ? d.submittedAt.toDate().toISOString() : str(d.submittedAt)
  const status: ActivityStatus = d.status === 'awaiting-review' ? 'awaiting-review' : 'graded'
  const endedBy: EndedBy = d.endedBy === 'time-up' ? 'time-up' : 'submitted'
  return {
    attemptId: id,
    quizId: str(d.quizId),
    quizName: quizTitle(d.quizName, d.quizNumber),
    topicName: str(d.topicName) || 'Untitled topic',
    subtopicNames: Array.isArray(d.subtopicNames) ? d.subtopicNames.filter((s: unknown) => typeof s === 'string') : [],
    day,
    submittedAt,
    status,
    endedBy,
    questionCount: num(d.questionCount),
    correct: num(d.correct),
    partial: num(d.partial),
    incorrect: num(d.incorrect),
    unanswered: num(d.unanswered),
    pending: num(d.pending),
    pointsAwarded: num(d.pointsAwarded),
    pointsPossible: num(d.pointsPossible),
    scorePct: typeof d.scorePct === 'number' && Number.isFinite(d.scorePct) ? Math.min(100, Math.max(0, d.scorePct)) : null,
    timeSpentSec: num(d.timeSpentSec),
  }
}

export interface ProfileYear {
  yearId: SchoolYearId
  /** Grade in that school year; null if the student has no record for it. */
  grade: Grade | null
  activity: ActivityItem[] // newest first
}

export async function readProfileYear(uid: string, yearId: SchoolYearId): Promise<ProfileYear> {
  const yearRef = db().doc(`users/${uid}/years/${yearId}`)
  const [yearSnap, activitySnap] = await Promise.all([
    yearRef.get(),
    yearRef.collection('activity').orderBy('submittedAt', 'desc').limit(MAX_ACTIVITY).get(),
  ])
  const grade = yearSnap.data()?.grade
  return {
    yearId,
    grade: isGrade(grade) ? grade : null,
    activity: activitySnap.docs.map((doc) => toActivityItem(doc.id, doc.data())).filter((a): a is ActivityItem => a !== null),
  }
}

import 'server-only'
import { cache } from 'react'
import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { db } from './firebase'
import type { ProfileFields, StudentProfile } from '../schema'
import { parseSchedule } from '../schedule'
import { currentSchoolYear, isGrade, type Grade, type StudentStatus } from '../school-year'

/* Student records. Layout (see docs/DATA_MODEL.md):
   users/{uid}                       public-to-self profile (no DOB/phone)
   users/{uid}/private/contact       DOB + phone (student sees own, admin sees all, never listed)
   users/{uid}/years/{yearId}        grade for that year + running statistics          */

export interface YearStats {
  completed: number
  correct: number
  incorrect: number
  unanswered: number
  pending: number
  pointsAwarded: number
  pointsPossible: number
  scoreSum: number
  bestScore: number
  timeSpentSec: number
  activeDays: number
}

export const EMPTY_STATS: YearStats = {
  completed: 0,
  correct: 0,
  incorrect: 0,
  unanswered: 0,
  pending: 0,
  pointsAwarded: 0,
  pointsPossible: 0,
  scoreSum: 0,
  bestScore: 0,
  timeSpentSec: 0,
  activeDays: 0,
}

const iso = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : typeof v === 'string' ? v : '')

export function toStudentProfile(uid: string, d: FirebaseFirestore.DocumentData): StudentProfile | null {
  if (d.role !== 'student' || !isGrade(d.grade)) return null
  return {
    uid,
    email: String(d.email ?? ''),
    name: String(d.name ?? ''),
    surname: String(d.surname ?? ''),
    grade: d.grade,
    status: (d.status as StudentStatus) ?? 'active',
    joinedYearId: String(d.joinedYearId ?? d.currentYearId),
    currentYearId: String(d.currentYearId),
    createdAt: iso(d.createdAt),
    schedule: parseSchedule(d.schedule),
  }
}

/** One read per request, however many components ask. */
export const readStudentProfile = cache(async (uid: string): Promise<StudentProfile | null> => {
  const snap = await db().doc(`users/${uid}`).get()
  return snap.exists ? toStudentProfile(uid, snap.data()!) : null
})

export async function readContact(uid: string): Promise<{ dateOfBirth: string; phone: string } | null> {
  const snap = await db().doc(`users/${uid}/private/contact`).get()
  if (!snap.exists) return null
  const d = snap.data()!
  return { dateOfBirth: String(d.dateOfBirth ?? ''), phone: String(d.phone ?? '') }
}

/** Creates every record a new student needs, atomically. Idempotent: a retry after success is a no-op. */
export async function createStudentRecords(
  uid: string,
  email: string,
  fields: ProfileFields,
  now: Date = new Date(),
): Promise<'created' | 'exists'> {
  const yearId = currentSchoolYear(now)
  const userRef = db().doc(`users/${uid}`)
  return db().runTransaction(async (tx) => {
    if ((await tx.get(userRef)).exists) return 'exists'
    tx.create(userRef, {
      role: 'student',
      email: email.toLowerCase(),
      name: fields.name,
      surname: fields.surname,
      grade: fields.grade satisfies Grade,
      status: 'active' satisfies StudentStatus,
      joinedYearId: yearId,
      currentYearId: yearId,
      // Lower-cased "name surname" for admin search; avoids scanning every document.
      searchName: `${fields.name} ${fields.surname}`.toLowerCase(),
      createdAt: FieldValue.serverTimestamp(),
    })
    tx.create(db().doc(`users/${uid}/private/contact`), {
      dateOfBirth: fields.dateOfBirth,
      phone: fields.phone,
      updatedAt: FieldValue.serverTimestamp(),
    })
    tx.create(db().doc(`users/${uid}/years/${yearId}`), {
      grade: fields.grade,
      startedAt: FieldValue.serverTimestamp(),
      stats: EMPTY_STATS,
    })
    return 'created'
  })
}

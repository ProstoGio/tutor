import 'server-only'
import { FieldValue } from 'firebase-admin/firestore'
import { currentSchoolYear, isGrade, isSchoolYearId, rolloverOutcome, schoolYearStart, type SchoolYearId, type StudentStatus } from '../school-year'
import { db } from './firebase'
import { logError } from './http'

/* The new school year (1 September, Tbilisi time).

   Each student's users/{uid}.currentYearId says which school year their grade belongs to. When it is
   behind the current year, the student is moved forward one year at a time (rolloverOutcome):
   7–10 go up a grade, 12 graduates, and 11 stays in 11 with status "awaiting-12-decision" until the
   student says whether they continue and the tutor confirms. Every year keeps its own
   users/{uid}/years/{yearId} record, so earlier years and their statistics are never touched.

   Idempotent: running it twice, from the nightly job and from the student's own page load at the
   same time, moves a student only once (a transaction re-checks currentYearId).

   gradeTransitionRequests/{uid}_{yearId}   { uid, yearId, name, surname, state, createdAt, decidedBy?, decidedAt? }
     state: 'pending' (student wants 12th grade) → 'approved' | 'declined' (by an admin)
            'not-continuing' (the student said no; nothing for the tutor to confirm)               */

const STATUSES: StudentStatus[] = ['active', 'awaiting-12-decision', 'not-continuing', 'graduated']

function nextYear(id: SchoolYearId): SchoolYearId {
  const start = schoolYearStart(id) + 1
  return `${start}-${start + 1}`
}

/** Brings one student up to the current school year. Returns how many years they moved. */
export async function rollStudent(uid: string, target: SchoolYearId = currentSchoolYear()): Promise<number> {
  const ref = db().doc(`users/${uid}`)
  return db().runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data()
    if (!d || d.role !== 'student' || !isGrade(d.grade) || !isSchoolYearId(d.currentYearId)) return 0
    if (d.currentYearId >= target) return 0

    let grade = d.grade
    let status: StudentStatus = STATUSES.includes(d.status) ? d.status : 'active'
    let year: SchoolYearId = d.currentYearId
    let steps = 0
    // A student away for several years moves one year at a time (at most 6: a whole school career).
    while (year < target && steps < 6) {
      const out = rolloverOutcome(grade, status)
      year = nextYear(year)
      grade = out.grade
      status = out.status
      steps++
    }
    if (year < target) year = target

    const yearRef = ref.collection('years').doc(year)
    const existing = await tx.get(yearRef)
    tx.update(ref, { grade, status, currentYearId: year, rolledOverAt: FieldValue.serverTimestamp() })
    // The new year's record; an existing one (e.g. from an attempt) only gets its grade filled in.
    if (!existing.exists) tx.set(yearRef, { grade, startedAt: FieldValue.serverTimestamp() })
    else if (!isGrade(existing.data()?.grade)) tx.set(yearRef, { grade }, { merge: true })
    tx.create(db().collection('adminAuditLogs').doc(), {
      action: 'student.rollover',
      actor: 'system',
      target: `users/${uid}`,
      before: { grade: d.grade, status: d.status ?? 'active', yearId: d.currentYearId },
      after: { grade, status, yearId: year },
      at: FieldValue.serverTimestamp(),
    })
    return steps
  })
}

/** The nightly job: every student whose year is behind. Cheap on other days (one query, no writes). */
export async function rollAllStudents(target: SchoolYearId = currentSchoolYear()): Promise<{ moved: number; failed: number }> {
  const snap = await db().collection('users').where('role', '==', 'student').get()
  const behind = snap.docs.filter((d) => isSchoolYearId(d.data().currentYearId) && d.data().currentYearId < target)
  let moved = 0
  let failed = 0
  for (const doc of behind) {
    try {
      if ((await rollStudent(doc.id, target)) > 0) moved++
    } catch (error) {
      failed++
      logError('rollover: student', error)
    }
  }
  return { moved, failed }
}

/* ---------- 11th → 12th grade ---------- */

export class TransitionError extends Error {}

const requestRef = (uid: string, yearId: SchoolYearId) => db().doc(`gradeTransitionRequests/${uid}_${yearId}`)

export type TwelfthAnswer = 'continue' | 'stop'

/** What the student sees: whether to ask, or that their answer is waiting for the tutor. */
export async function twelfthState(uid: string, status: StudentStatus, yearId: SchoolYearId = currentSchoolYear()): Promise<'ask' | 'pending' | null> {
  if (status !== 'awaiting-12-decision') return null
  const r = (await requestRef(uid, yearId).get()).data()
  return r?.state === 'pending' ? 'pending' : 'ask'
}

/** The student's answer. "Continue" sends a request the tutor confirms; "stop" keeps their grade. */
export async function answerTwelfth(uid: string, answer: unknown): Promise<'pending' | 'not-continuing'> {
  if (answer !== 'continue' && answer !== 'stop') throw new TransitionError('Choose an answer.')
  const yearId = currentSchoolYear()
  const userRef = db().doc(`users/${uid}`)
  return db().runTransaction(async (tx) => {
    const d = (await tx.get(userRef)).data()
    if (!d || d.role !== 'student' || d.status !== 'awaiting-12-decision') throw new TransitionError('There’s nothing to answer right now.')
    const base = { uid, yearId, name: String(d.name ?? ''), surname: String(d.surname ?? ''), createdAt: FieldValue.serverTimestamp() }
    if (answer === 'continue') {
      tx.set(requestRef(uid, yearId), { ...base, state: 'pending' })
      return 'pending' as const
    }
    tx.set(requestRef(uid, yearId), { ...base, state: 'not-continuing' })
    tx.update(userRef, { status: 'not-continuing' })
    return 'not-continuing' as const
  })
}

export interface TransitionRequest {
  uid: string
  yearId: SchoolYearId
  name: string
  surname: string
  createdAt: string | null
}

/** Requests waiting for the tutor, oldest first (the admin's notification area). */
export async function pendingRequests(): Promise<TransitionRequest[]> {
  const snap = await db().collection('gradeTransitionRequests').where('state', '==', 'pending').get()
  return snap.docs
    .map((doc) => {
      const d = doc.data()
      const at = d.createdAt && typeof d.createdAt.toDate === 'function' ? d.createdAt.toDate().toISOString() : null
      return { uid: String(d.uid), yearId: String(d.yearId), name: String(d.name ?? ''), surname: String(d.surname ?? ''), createdAt: at }
    })
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
}

const UID = /^[A-Za-z0-9]{1,128}$/

/** The tutor's decision, for a student still deciding on 12th grade (with or without a request). */
export async function decideTwelfth(uid: unknown, approve: unknown, actor: string): Promise<{ grade: number; status: StudentStatus }> {
  if (typeof uid !== 'string' || !UID.test(uid)) throw new TransitionError('Unknown student')
  const yearId = currentSchoolYear()
  const userRef = db().doc(`users/${uid}`)
  const yearRef = userRef.collection('years').doc(yearId)
  return db().runTransaction(async (tx) => {
    const [user, req] = await Promise.all([tx.get(userRef), tx.get(requestRef(uid, yearId))])
    const d = user.data()
    if (!d || d.role !== 'student') throw new TransitionError('This student no longer exists.')
    if (d.status !== 'awaiting-12-decision' || d.grade !== 11) throw new TransitionError('This student isn’t waiting for a 12th-grade decision.')
    const yes = approve === true
    const next = yes ? { grade: 12, status: 'active' as const } : { grade: 11, status: 'not-continuing' as const }
    tx.update(userRef, next)
    if (yes) tx.set(yearRef, { grade: 12 }, { merge: true })
    if (req.exists) tx.update(requestRef(uid, yearId), { state: yes ? 'approved' : 'declined', decidedBy: actor, decidedAt: FieldValue.serverTimestamp() })
    tx.create(db().collection('adminAuditLogs').doc(), {
      action: yes ? 'student.grade12.approve' : 'student.grade12.decline',
      actor,
      target: `users/${uid}`,
      before: { grade: d.grade, status: d.status },
      after: next,
      at: FieldValue.serverTimestamp(),
    })
    return next
  })
}

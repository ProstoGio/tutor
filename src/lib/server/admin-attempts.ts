import 'server-only'
import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { z } from 'zod'
import { markStatus, summarize, type AttemptReview } from '../attempts'
import type { QuestionResult } from '../schema'
import { readVersion, toReview } from './attempts'
import { db } from './firebase'
import { quizTitle } from '../quizzes'
import { toStudentProfile } from './students'

/* The tutor's side of attempts: the marking queue, marking written answers and reopening a quiz.
   Every caller must have passed requireAdmin()/adminPage() first. Nothing here deletes history:
   marking rewrites the attempt's results (and its activity record) in one transaction with an
   audit log entry; reopening only changes the student's quiz status and keeps the attempt. */

export class MarkingError extends Error {}

const ID = /^[A-Za-z0-9_-]{1,200}$/
const MAX_QUEUE = 300
const iso = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : null)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

export interface Student {
  uid: string
  name: string
  surname: string
  grade: number | null
}

async function readStudents(uids: string[]): Promise<Map<string, Student>> {
  const unique = [...new Set(uids)].filter((u) => ID.test(u))
  if (!unique.length) return new Map()
  const snaps = await db().getAll(...unique.map((u) => db().doc(`users/${u}`)))
  return new Map(
    snaps.map((s) => {
      const p = s.exists ? toStudentProfile(s.id, s.data()!) : null
      return [s.id, { uid: s.id, name: p?.name ?? 'Unknown', surname: p?.surname ?? 'student', grade: p?.grade ?? null }]
    }),
  )
}

/* ---------- lists ---------- */

export interface AttemptRow {
  attemptId: string
  uid: string
  student: Student | null
  quizId: string
  quizName: string
  round: number
  status: 'in_progress' | 'submitted'
  startedAt: string | null
  submittedAt: string | null
  scorePct: number | null
  pending: number
  /** This attempt is the student's current completed one, so the quiz can be reopened from it. */
  canReopen: boolean
  reopenedAt: string | null
}

function toRow(id: string, a: FirebaseFirestore.DocumentData, student: Student | null, canReopen: boolean): AttemptRow {
  return {
    attemptId: id,
    uid: String(a.uid ?? ''),
    student,
    quizId: String(a.quizId ?? ''),
    quizName: quizTitle(a.quizName, a.quizNumber),
    round: num(a.round) || 1,
    status: a.status === 'submitted' ? 'submitted' : 'in_progress',
    startedAt: iso(a.startedAt),
    submittedAt: iso(a.submittedAt),
    scorePct: typeof a.scorePct === 'number' ? a.scorePct : null,
    pending: num(a.pending),
    canReopen,
    reopenedAt: iso(a.reopenedAt),
  }
}

/** Submitted attempts with written answers still to mark, oldest first. */
export async function listMarkingQueue(): Promise<AttemptRow[]> {
  const snap = await db().collection('quizAttempts').where('pending', '>', 0).limit(MAX_QUEUE).get()
  const students = await readStudents(snap.docs.map((d) => String(d.data().uid ?? '')))
  return snap.docs
    .filter((d) => d.data().status === 'submitted')
    .map((d) => toRow(d.id, d.data(), students.get(String(d.data().uid)) ?? null, false))
    .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))
}

/** Every attempt of one student, newest first, with which ones can reopen their quiz. */
export async function listStudentAttempts(uid: string): Promise<AttemptRow[]> {
  if (!ID.test(uid)) return []
  const [snap, statusSnap] = await Promise.all([
    db().collection('quizAttempts').where('uid', '==', uid).get(),
    db().collection(`users/${uid}/quizStatus`).get(),
  ])
  const status = new Map(statusSnap.docs.map((d) => [d.id, d.data()]))
  return snap.docs
    .map((d) => {
      const a = d.data()
      const st = status.get(String(a.quizId))
      return toRow(d.id, a, null, a.status === 'submitted' && st?.state === 'completed' && st.attemptId === d.id)
    })
    .sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''))
}

/* ---------- one attempt ---------- */

export interface MarkingView {
  review: AttemptReview
  student: Student
  /** Marking notes for written answers, by question id. Admin only. */
  guidance: Record<string, string>
  canReopen: boolean
  reopened: { at: string | null; by: string; reason: string } | null
  marked: { at: string | null; by: string } | null
}

export async function readAttemptForMarking(attemptId: string): Promise<MarkingView | null> {
  if (!ID.test(attemptId)) return null
  const a = (await db().doc(`quizAttempts/${attemptId}`).get()).data()
  if (!a || a.status !== 'submitted' || typeof a.uid !== 'string') return null
  const [review, version, students, st] = await Promise.all([
    toReview(attemptId, a),
    readVersion(a.quizId, a.version),
    readStudents([a.uid]),
    db().doc(`users/${a.uid}/quizStatus/${a.quizId}`).get(),
  ])
  const status = st.data()
  const guidance: Record<string, string> = {}
  for (const q of version.questions) if (q.type === 'long' && q.guidance) guidance[q.id] = q.guidance
  return {
    review,
    student: students.get(a.uid) ?? { uid: a.uid, name: 'Unknown', surname: 'student', grade: null },
    guidance,
    canReopen: status?.state === 'completed' && status.attemptId === attemptId,
    reopened: a.reopenedAt ? { at: iso(a.reopenedAt), by: String(a.reopenedBy ?? ''), reason: String(a.reopenReason ?? '') } : null,
    marked: a.markedAt ? { at: iso(a.markedAt), by: String(a.markedBy ?? '') } : null,
  }
}

/* ---------- marking ---------- */

export const marksSchema = z
  .record(
    z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
    z.object({
      awarded: z.number().int('Use whole points').min(0, 'Points can’t be negative'),
      feedback: z.string().trim().max(2000, 'Keep the comment under 2000 characters').default(''),
    }),
  )
  .refine((m) => Object.keys(m).length > 0, 'Nothing to save')
export type Marks = z.input<typeof marksSchema>

/** Gives points (and an optional comment) to written answers, then recounts the attempt, its activity
 *  record (calendar, list, statistics) and the quiz's score badge — together, in one transaction. */
export async function saveMarks(attemptId: string, raw: unknown, actor: string): Promise<{ pending: number; scorePct: number | null }> {
  if (!ID.test(attemptId)) throw new MarkingError('Unknown attempt')
  const parsed = marksSchema.safeParse(raw)
  if (!parsed.success) throw new MarkingError(parsed.error.issues[0]?.message ?? 'Check the marks and try again.')
  const marks = parsed.data

  const ref = db().doc(`quizAttempts/${attemptId}`)
  const first = (await ref.get()).data()
  if (!first || first.status !== 'submitted') throw new MarkingError('This attempt isn’t submitted yet.')
  const version = await readVersion(first.quizId, first.version)
  const long = new Map(version.questions.filter((q) => q.type === 'long').map((q) => [q.id, q]))

  return db().runTransaction(async (tx) => {
    const a = (await tx.get(ref)).data()
    if (!a || a.status !== 'submitted') throw new MarkingError('This attempt isn’t submitted yet.')
    const activityRef = db().doc(`users/${a.uid}/years/${a.yearId}/activity/${attemptId}`)
    const statusRef = db().doc(`users/${a.uid}/quizStatus/${a.quizId}`)
    const [activity, status] = await Promise.all([tx.get(activityRef), tx.get(statusRef)])

    const results: Record<string, QuestionResult> = { ...(a.results ?? {}) }
    for (const [qid, mark] of Object.entries(marks)) {
      const q = long.get(qid)
      if (!q) throw new MarkingError('Only written answers are marked by hand.')
      const prev = results[qid]
      if (!prev || prev.status === 'unanswered') throw new MarkingError('A blank answer can’t be marked.')
      if (mark.awarded > q.points) throw new MarkingError(`Question worth ${q.points} ${q.points === 1 ? 'point' : 'points'}: give at most that.`)
      // Firestore rejects undefined, so the comment key is left out when empty.
      results[qid] = { status: markStatus(mark.awarded, q.points), awarded: mark.awarded, possible: q.points, ...(mark.feedback ? { feedback: mark.feedback } : {}) }
    }

    const o = summarize(results)
    const counts = {
      correct: o.correct,
      partial: o.partial,
      incorrect: o.incorrect,
      unanswered: o.unanswered,
      pending: o.pending,
      pointsAwarded: o.pointsAwarded,
      pointsPossible: o.pointsPossible,
      scorePct: o.scorePct,
    }
    const now = FieldValue.serverTimestamp()
    tx.update(ref, { results, ...counts, markedAt: now, markedBy: actor })
    if (activity.exists) tx.update(activityRef, { ...counts, status: o.status })
    if (status.data()?.state === 'completed' && status.data()?.attemptId === attemptId) tx.update(statusRef, { scorePct: o.scorePct })
    tx.create(db().collection('adminAuditLogs').doc(), {
      action: 'attempt.mark',
      actor,
      target: `quizAttempts/${attemptId}`,
      before: { pointsAwarded: num(a.pointsAwarded), pending: num(a.pending), scorePct: a.scorePct ?? null },
      after: { pointsAwarded: o.pointsAwarded, pending: o.pending, scorePct: o.scorePct, questions: Object.keys(marks) },
      at: now,
    })
    return { pending: o.pending, scorePct: o.scorePct }
  })
}

/* ---------- reopening ---------- */

/** Lets the student take the quiz again. The finished attempt, its answers, results and activity
 *  record all stay; the reopening is recorded on the attempt, on the status and in the audit log. */
export async function reopenQuiz(attemptId: string, reason: string, actor: string): Promise<void> {
  if (!ID.test(attemptId)) throw new MarkingError('Unknown attempt')
  const note = reason.trim().slice(0, 500)
  const ref = db().doc(`quizAttempts/${attemptId}`)

  await db().runTransaction(async (tx) => {
    const a = (await tx.get(ref)).data()
    if (!a || a.status !== 'submitted') throw new MarkingError('Only a finished quiz can be reopened.')
    const statusRef = db().doc(`users/${a.uid}/quizStatus/${a.quizId}`)
    const st = (await tx.get(statusRef)).data()
    if (st?.state !== 'completed' || st.attemptId !== attemptId) throw new MarkingError('This quiz is already open again for the student.')

    const now = FieldValue.serverTimestamp()
    // The next attempt's round is resetCount + 1, so it can never collide with this one.
    const resetCount = Math.max(num(st.resetCount) + 1, num(a.round) || 1)
    tx.set(
      statusRef,
      {
        state: 'available',
        resetCount,
        lastAttemptId: attemptId,
        reopenedAt: now,
        reopenedBy: actor,
        attemptId: FieldValue.delete(),
        scorePct: FieldValue.delete(),
        completedAt: FieldValue.delete(),
        deadline: FieldValue.delete(),
      },
      { merge: true },
    )
    tx.update(ref, { reopenedAt: now, reopenedBy: actor, reopenReason: note })
    tx.create(db().collection('adminAuditLogs').doc(), {
      action: 'quiz.reopen',
      actor,
      target: `users/${a.uid}/quizStatus/${a.quizId}`,
      before: { state: 'completed', attemptId },
      after: { state: 'available', resetCount },
      reason: note,
      at: now,
    })
  })
}

/** For the overview tile and the nav badge. */
export async function countMarkingQueue(): Promise<number> {
  return (await listMarkingQueue()).length
}

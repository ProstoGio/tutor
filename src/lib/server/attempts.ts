import 'server-only'
import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import {
  acceptsAnswers,
  attemptId as makeAttemptId,
  cleanAnswers,
  endOf,
  inOrder,
  outcome,
  shuffledOrder,
  toReviewQuestion,
  type Answers,
  type AttemptResult,
  type AttemptReview,
  type LiveAttempt,
  type QuizHeader,
} from '../attempts'
import { questionSchema, toPublicQuestion, type PublicQuestion, type Question } from '../schema'
import { schoolYearOf, tbilisiDay, type Grade } from '../school-year'
import { db } from './firebase'
import { quizTitle } from '../quizzes'
import { logError } from './http'

/* Student quiz attempts, server side. Every function takes the uid from the verified session —
   never from the browser — and re-checks ownership, grade and the server-clock deadline.
   Data layout: see src/lib/attempts.ts. */

export class AttemptError extends Error {}

const ID = /^[A-Za-z0-9_-]{1,200}$/

/* ---------- quiz versions (immutable, so safe to keep in memory) ---------- */

export interface Version {
  questions: Question[]
  public: PublicQuestion[]
  header: QuizHeader
}

const versionCache = new Map<string, Version>()

export async function readVersion(quizId: string, version: number): Promise<Version> {
  const key = `${quizId}/${version}`
  const hit = versionCache.get(key)
  if (hit) return hit
  const d = (await db().doc(`quizzes/${quizId}/versions/${version}`).get()).data()
  if (!d) throw new AttemptError('This quiz can’t be opened right now.')
  const questions = (Array.isArray(d.questions) ? d.questions : []).flatMap((q: unknown) => {
    const parsed = questionSchema.safeParse(q)
    if (!parsed.success) logError(`attempt: unreadable question in ${key}`, parsed.error)
    return parsed.success ? [parsed.data] : []
  })
  const v: Version = {
    questions,
    public: questions.map(toPublicQuestion),
    header: {
      id: quizId,
      name: quizTitle(d.name, d.number),
      topicName: typeof d.topicName === 'string' ? d.topicName : 'Topic',
      subtopicNames: Array.isArray(d.subtopicNames) ? d.subtopicNames.filter((s: unknown) => typeof s === 'string') : [],
      durationMin: Number(d.durationMin ?? 0),
      questionCount: questions.length,
      totalPoints: questions.reduce((n, q) => n + q.points, 0),
    },
  }
  if (versionCache.size > 200) versionCache.clear()
  versionCache.set(key, v)
  return v
}

const ms = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : 0)
const iso = (v: unknown) => new Date(ms(v)).toISOString()
const statusRef = (uid: string, quizId: string) => db().doc(`users/${uid}/quizStatus/${quizId}`)

/* ---------- start ---------- */

export type StartResult = { attemptId: string } | { completed: true }

/** Starts the student's attempt, or returns the one already running. Safe to call twice. */
export async function startAttempt(uid: string, grade: Grade, quizId: string): Promise<StartResult> {
  if (!ID.test(quizId)) throw new AttemptError('This quiz isn’t available.')
  const quizRef = db().doc(`quizzes/${quizId}`)
  const stRef = statusRef(uid, quizId)

  return db().runTransaction(async (tx) => {
    const [quizSnap, stSnap, userSnap] = await Promise.all([tx.get(quizRef), tx.get(stRef), tx.get(db().doc(`users/${uid}`))])
    const st = stSnap.data()
    if (st?.state === 'in_progress' && typeof st.attemptId === 'string') return { attemptId: st.attemptId }
    if (st?.state === 'completed') return { completed: true as const }
    // Students who no longer attend keep their history but start nothing new (one already running may finish).
    if (userSnap.data()?.status === 'graduated') throw new AttemptError('You no longer attend, so new quizzes are closed. Your past results stay on your profile.')

    const q = quizSnap.data()
    // Grade and publication are checked here, on the server, whatever link the browser used.
    if (!q || q.status !== 'published' || q.grade !== grade || typeof q.currentVersion !== 'number' || q.currentVersion < 1) {
      throw new AttemptError('This quiz isn’t available for your grade.')
    }
    const version = await readVersion(quizId, q.currentVersion)
    if (!version.questions.length || version.header.durationMin < 1) throw new AttemptError('This quiz can’t be opened right now.')

    const resetCount = typeof st?.resetCount === 'number' ? st.resetCount : 0
    const id = makeAttemptId(quizId, uid, resetCount + 1)
    const ref = db().doc(`quizAttempts/${id}`)
    const existing = await tx.get(ref)
    if (existing.exists) {
      // The status was lost but the attempt exists: point the status back at it rather than restart.
      const a = existing.data()!
      const done = a.status === 'submitted'
      tx.set(stRef, done ? { state: 'completed', attemptId: id, scorePct: a.scorePct ?? null } : { state: 'in_progress', attemptId: id, deadline: a.deadline }, { merge: true })
      return done ? { completed: true as const } : { attemptId: id }
    }

    const now = Timestamp.now()
    const deadline = Timestamp.fromMillis(now.toMillis() + version.header.durationMin * 60_000)
    tx.create(ref, {
      uid,
      quizId,
      quizName: version.header.name,
      version: q.currentVersion,
      grade,
      round: resetCount + 1,
      // This student's own question order (stable across reloads, different for each student and retake).
      order: shuffledOrder(version.questions.map((x) => x.id), id),
      status: 'in_progress',
      startedAt: now,
      deadline,
      answers: {},
      updatedAt: now,
    })
    tx.set(stRef, { state: 'in_progress', attemptId: id, deadline, startedAt: now, resetCount }, { merge: true })
    tx.update(quizRef, { attemptCount: FieldValue.increment(1) })
    return { attemptId: id }
  })
}

/* ---------- autosave ---------- */

export type SaveResult = { saved: true; at: string } | { closed: true }

export async function saveAnswers(uid: string, attemptId: string, raw: unknown): Promise<SaveResult> {
  if (!ID.test(attemptId)) throw new AttemptError('Unknown attempt')
  const ref = db().doc(`quizAttempts/${attemptId}`)
  const snap = await ref.get()
  const a = snap.data()
  if (!a || a.uid !== uid) throw new AttemptError('Unknown attempt')
  const version = await readVersion(a.quizId, a.version)
  const answers = cleanAnswers(version.public, raw)

  return db().runTransaction(async (tx) => {
    const cur = (await tx.get(ref)).data()
    const now = Date.now()
    if (!cur || cur.status !== 'in_progress' || !acceptsAnswers(now, ms(cur.deadline))) return { closed: true as const }
    tx.update(ref, { answers, updatedAt: Timestamp.fromMillis(now) })
    return { saved: true as const, at: new Date(now).toISOString() }
  })
}

/* ---------- submit (also used when time runs out) ---------- */

/** Grades and closes an attempt. Idempotent: a second call returns without changing anything.
 *  Answers sent with the call count only while the server still accepts answers. In ONE transaction:
 *  attempt result → quiz marked completed → activity record (profile calendar, list and statistics). */
export async function finishAttempt(uid: string, attemptId: string, raw?: unknown): Promise<void> {
  if (!ID.test(attemptId)) throw new AttemptError('Unknown attempt')
  const ref = db().doc(`quizAttempts/${attemptId}`)
  const first = (await ref.get()).data()
  if (!first || first.uid !== uid) throw new AttemptError('Unknown attempt')
  if (first.status === 'submitted') return
  const version = await readVersion(first.quizId, first.version)

  await db().runTransaction(async (tx) => {
    const a = (await tx.get(ref)).data()
    if (!a || a.status === 'submitted') return
    const now = Date.now()
    const deadline = ms(a.deadline)
    const stored = cleanAnswers(version.public, a.answers)
    const answers: Answers = raw !== undefined && acceptsAnswers(now, deadline) ? cleanAnswers(version.public, raw) : stored
    const { endedAt, endedBy } = endOf(now, deadline)
    const result = outcome(version.questions, answers)
    const day = tbilisiDay(new Date(endedAt))
    const yearId = schoolYearOf(day)
    const timeSpentSec = Math.max(0, Math.round((endedAt - ms(a.startedAt)) / 1000))
    const yearRef = db().doc(`users/${uid}/years/${yearId}`)
    const year = await tx.get(yearRef)

    const summary = {
      correct: result.correct,
      partial: result.partial,
      incorrect: result.incorrect,
      unanswered: result.unanswered,
      pending: result.pending,
      pointsAwarded: result.pointsAwarded,
      pointsPossible: result.pointsPossible,
      scorePct: result.scorePct,
      timeSpentSec,
    }
    const submittedAt = Timestamp.fromMillis(endedAt)
    tx.update(ref, {
      status: 'submitted',
      answers,
      results: result.results,
      ...summary,
      endedBy,
      submittedAt,
      finishedAt: Timestamp.fromMillis(now),
      day,
      yearId,
    })
    tx.set(
      statusRef(uid, a.quizId),
      { state: 'completed', attemptId, scorePct: result.scorePct, completedAt: submittedAt, deadline: FieldValue.delete() },
      { merge: true },
    )
    if (!year.exists) tx.set(yearRef, { grade: a.grade, startedAt: submittedAt })
    tx.set(yearRef.collection('activity').doc(attemptId), {
      quizId: a.quizId,
      quizName: version.header.name,
      topicName: version.header.topicName,
      subtopicNames: version.header.subtopicNames,
      day,
      submittedAt,
      status: result.status,
      endedBy,
      questionCount: version.questions.length,
      ...summary,
    })
  })
}

/** Closes the student's attempts whose time (plus grace) is over. Run when their quiz list or a quiz opens,
 *  so a quiz left running never stays "in progress" forever. */
export async function finishExpired(uid: string, statuses: { quizId: string; attemptId: string; deadline: number }[]): Promise<string[]> {
  const now = Date.now()
  const due = statuses.filter((s) => !acceptsAnswers(now, s.deadline))
  const done = await Promise.allSettled(due.map((s) => finishAttempt(uid, s.attemptId)))
  done.forEach((r) => r.status === 'rejected' && logError('attempt: finish expired', r.reason))
  return due.filter((_, i) => done[i].status === 'fulfilled').map((s) => s.quizId)
}

/* ---------- what the quiz page shows ---------- */

export type QuizPageState =
  | { kind: 'unavailable' }
  | { kind: 'start'; quiz: QuizHeader }
  | { kind: 'live'; attempt: LiveAttempt }
  | { kind: 'result'; result: AttemptResult }

/** The numbers of one of the student's own finished attempts (from the profile's activity list),
 *  even an older one from before the tutor reopened the quiz. Null for anything else. */
export async function readOwnAttempt(uid: string, quizId: string, attemptId: string): Promise<AttemptResult | null> {
  if (!ID.test(quizId) || !/^[A-Za-z0-9_-]{1,200}$/.test(attemptId)) return null
  const a = (await db().doc(`quizAttempts/${attemptId}`).get()).data()
  if (!a || a.uid !== uid || a.quizId !== quizId || a.status !== 'submitted') return null
  return toResult(attemptId, a)
}

export async function readQuizPage(uid: string, grade: Grade, quizId: string): Promise<QuizPageState> {
  if (!ID.test(quizId)) return { kind: 'unavailable' }
  const [stSnap, quizSnap] = await Promise.all([statusRef(uid, quizId).get(), db().doc(`quizzes/${quizId}`).get()])
  const st = stSnap.data()
  const q = quizSnap.data()
  const attemptId = typeof st?.attemptId === 'string' ? st.attemptId : null

  if (st?.state === 'in_progress' && attemptId) {
    if (!acceptsAnswers(Date.now(), ms(st.deadline))) await finishAttempt(uid, attemptId)
    const a = (await db().doc(`quizAttempts/${attemptId}`).get()).data()
    if (a && a.uid === uid) {
      if (a.status === 'submitted') return { kind: 'result', result: await toResult(attemptId, a) }
      const version = await readVersion(quizId, a.version)
      return {
        kind: 'live',
        attempt: {
          attemptId,
          quiz: version.header,
          questions: inOrder(version.public, a.order),
          answers: cleanAnswers(version.public, a.answers),
          deadline: iso(a.deadline),
          serverNow: new Date().toISOString(),
        },
      }
    }
  }

  // A finished attempt stays viewable by its owner, even after moving up a grade.
  if (st?.state === 'completed' && attemptId) {
    const a = (await db().doc(`quizAttempts/${attemptId}`).get()).data()
    if (a && a.uid === uid && a.status === 'submitted') return { kind: 'result', result: await toResult(attemptId, a) }
  }

  if (!q || q.status !== 'published' || q.grade !== grade || typeof q.currentVersion !== 'number') return { kind: 'unavailable' }
  return { kind: 'start', quiz: (await readVersion(quizId, q.currentVersion)).header }
}

/** What a student gets back about a finished attempt: counts, points and times, nothing per question. */
export async function toResult(attemptId: string, a: FirebaseFirestore.DocumentData): Promise<AttemptResult> {
  const version = await readVersion(a.quizId, a.version)
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return {
    attemptId,
    quiz: version.header,
    outcome: {
      correct: num(a.correct),
      partial: num(a.partial),
      incorrect: num(a.incorrect),
      unanswered: num(a.unanswered),
      pending: num(a.pending),
      pointsAwarded: num(a.pointsAwarded),
      pointsPossible: num(a.pointsPossible),
      scorePct: typeof a.scorePct === 'number' ? a.scorePct : null,
      status: num(a.pending) > 0 ? 'awaiting-review' : 'graded',
    },
    startedAt: iso(a.startedAt),
    submittedAt: iso(a.submittedAt),
    endedBy: a.endedBy === 'time-up' ? 'time-up' : 'submitted',
    timeSpentSec: num(a.timeSpentSec),
  }
}

/** The tutor's review: the result plus every question, answer and answer key. Admin pages only. */
export async function toReview(attemptId: string, a: FirebaseFirestore.DocumentData): Promise<AttemptReview> {
  const [result, version] = await Promise.all([toResult(attemptId, a), readVersion(a.quizId, a.version)])
  const answers = cleanAnswers(version.public, a.answers)
  const results = (a.results ?? {}) as Record<string, never>
  return { ...result, questions: version.questions.map((q) => toReviewQuestion(q, answers[q.id], results[q.id])) }
}

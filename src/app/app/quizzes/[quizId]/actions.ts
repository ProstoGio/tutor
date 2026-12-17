'use server'
import { AttemptError, finishAttempt, saveAnswers, startAttempt, type SaveResult, type StartResult } from '@/lib/server/attempts'
import { logError } from '@/lib/server/http'
import { AuthError, requireStudent } from '@/lib/server/session'

/* Student quiz Server Actions. The uid and grade come from the verified session, never the browser;
   everything else the browser sends is re-validated in src/lib/server/attempts.ts. */

export type AttemptActionResult<T> = { ok: true; data: T } | { ok: false; error: string; signedOut?: boolean }

async function guarded<T>(context: string, run: (uid: string, grade: Parameters<typeof startAttempt>[1]) => Promise<T>): Promise<AttemptActionResult<T>> {
  try {
    const { session, profile } = await requireStudent()
    return { ok: true, data: await run(session.uid, profile.grade) }
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, error: 'Your session has ended. Sign in again; your answers are saved.', signedOut: true }
    if (error instanceof AttemptError) return { ok: false, error: error.message }
    logError(`attempt: ${context}`, error)
    return { ok: false, error: 'Couldn’t reach the server. Check your connection; your answers are kept on this page.' }
  }
}

const text = (v: unknown) => (typeof v === 'string' ? v : '')

export async function startAttemptAction(quizId: unknown): Promise<AttemptActionResult<StartResult>> {
  return guarded('start', (uid, grade) => startAttempt(uid, grade, text(quizId)))
}

export async function saveAnswersAction(attemptId: unknown, answers: unknown): Promise<AttemptActionResult<SaveResult>> {
  return guarded('save', (uid) => saveAnswers(uid, text(attemptId), answers))
}

export async function submitAttemptAction(attemptId: unknown, answers: unknown): Promise<AttemptActionResult<null>> {
  return guarded('submit', async (uid) => {
    await finishAttempt(uid, text(attemptId), answers)
    return null
  })
}

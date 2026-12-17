'use server'
import { MarkingError, reopenQuiz, saveMarks } from '@/lib/server/admin-attempts'
import { logError } from '@/lib/server/http'
import { AuthError, requireAdmin } from '@/lib/server/session'

/* Admin-only: marking written answers and reopening quizzes. Inputs are re-validated in
   src/lib/server/admin-attempts.ts; the actor is the verified admin's email. */

export type MarkingActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

async function guarded<T>(context: string, run: (actor: string) => Promise<T>): Promise<MarkingActionResult<T>> {
  try {
    const session = await requireAdmin()
    return { ok: true, data: await run(session.email) }
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, error: 'Your session has ended. Sign in again as the admin.' }
    if (error instanceof MarkingError) return { ok: false, error: error.message }
    logError(`marking: ${context}`, error)
    return { ok: false, error: 'That didn’t save. Check your connection and try again.' }
  }
}

const text = (v: unknown) => (typeof v === 'string' ? v : '')

export async function saveMarksAction(attemptId: unknown, marks: unknown) {
  return guarded('mark', (actor) => saveMarks(text(attemptId), marks, actor))
}

export async function reopenQuizAction(attemptId: unknown, reason: unknown) {
  return guarded('reopen', async (actor) => {
    await reopenQuiz(text(attemptId), text(reason), actor)
    return null
  })
}

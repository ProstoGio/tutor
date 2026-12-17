'use server'
import { answerTwelfth, TransitionError } from '@/lib/server/grade-rollover'
import { logError } from '@/lib/server/http'
import { AuthError, requireStudent } from '@/lib/server/session'

/* The student's answer to "Are you continuing into 12th grade?". The uid comes from the session. */
export async function answerTwelfthAction(answer: unknown): Promise<{ ok: true; data: 'pending' | 'not-continuing' } | { ok: false; error: string }> {
  try {
    const { session } = await requireStudent()
    return { ok: true, data: await answerTwelfth(session.uid, answer) }
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, error: 'Your session has ended. Sign in again.' }
    if (error instanceof TransitionError) return { ok: false, error: error.message }
    logError('twelfth: answer', error)
    return { ok: false, error: 'That didn’t save. Check your connection and try again.' }
  }
}

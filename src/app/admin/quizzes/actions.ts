'use server'
import { editorQuizSchema, type PublishIssue } from '@/lib/quiz-editor'
import { deleteQuiz, QuizError, saveQuiz, setQuizArchived, type QuizAdminStatus, type SaveResult } from '@/lib/server/admin-quizzes'
import { logError } from '@/lib/server/http'
import { AuthError, requireAdmin } from '@/lib/server/session'

/* Admin-only Server Actions for the quiz builder. Every input is re-validated here. */

export type QuizActionResult<T> = { ok: true; data: T } | { ok: false; error: string; field?: string; issues?: PublishIssue[] }

async function guarded<T>(context: string, run: (actor: string) => Promise<T>): Promise<QuizActionResult<T>> {
  try {
    const session = await requireAdmin()
    return { ok: true, data: await run(session.email) }
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, error: 'Your session has ended. Sign in again as the admin.' }
    if (error instanceof QuizError) return { ok: false, error: error.message, field: error.field, issues: error.issues }
    logError(`quiz: ${context}`, error)
    return { ok: false, error: 'That didn’t save. Check your connection and try again.' }
  }
}

const idOk = (id: unknown): id is string | null => id === null || (typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id))

export async function saveQuizAction(id: unknown, quiz: unknown, publish: unknown): Promise<QuizActionResult<SaveResult>> {
  return guarded('save', async (actor) => {
    if (!idOk(id)) throw new QuizError('Unknown quiz')
    const parsed = editorQuizSchema.safeParse(quiz)
    if (!parsed.success) throw new QuizError('Some fields are too long or invalid. Check the quiz and try again.')
    return saveQuiz(id, parsed.data, actor, publish === true)
  })
}

export async function archiveQuizAction(id: unknown, archived: unknown): Promise<QuizActionResult<QuizAdminStatus>> {
  return guarded('archive', async (actor) => {
    if (typeof id !== 'string' || !idOk(id)) throw new QuizError('Unknown quiz')
    return setQuizArchived(id, archived === true, actor)
  })
}

export async function deleteQuizAction(id: unknown): Promise<QuizActionResult<null>> {
  return guarded('delete', async (actor) => {
    if (typeof id !== 'string' || !idOk(id)) throw new QuizError('Unknown quiz')
    await deleteQuiz(id, actor)
    return null
  })
}

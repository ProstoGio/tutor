'use server'
import { editorQuizSchema, type PublishIssue } from '@/lib/quiz-editor'
import { z } from 'zod'
import { GRADES } from '@/lib/school-year'
import { deleteQuiz, QuizError, saveQuiz, saveQuizOrder, setQuizArchived, type QuizAdminStatus, type SaveResult } from '@/lib/server/admin-quizzes'
import { logError } from '@/lib/server/http'
import { ImageError, MAX_IMAGE_BYTES, saveImage } from '@/lib/server/images'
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
    if (error instanceof ImageError) return { ok: false, error: error.message }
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

/** A picture for a question, already shrunk in the browser. Checked again here: size, real image
 *  bytes (not the name or declared type), and pixel size. */
export async function uploadQuestionImageAction(form: FormData): Promise<QuizActionResult<{ id: string; w: number; h: number }>> {
  return guarded('image', async (actor) => {
    const file = form.get('file')
    if (!(file instanceof Blob)) throw new ImageError('Choose a picture.')
    if (file.size > MAX_IMAGE_BYTES) throw new ImageError('That picture is too large even after shrinking. Try a smaller one.')
    const bytes = new Uint8Array(await file.arrayBuffer())
    return saveImage(bytes, Number(form.get('w')), Number(form.get('h')), actor)
  })
}

const quizId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)
const orderSchema = z.object({
  grade: z.number().int().refine((g) => (GRADES as readonly number[]).includes(g)).nullable(),
  topicId: z.string().min(1).max(120).nullable(),
  subtopicIds: z.array(z.string().min(1).max(160)).max(30),
  ids: z.array(quizId).max(2000),
})

export async function saveQuizOrderAction(order: unknown): Promise<QuizActionResult<null>> {
  return guarded('order', async (actor) => {
    const parsed = orderSchema.safeParse(order)
    if (!parsed.success) throw new QuizError('That order couldn’t be saved. Reload the page and try again.')
    await saveQuizOrder(parsed.data, actor)
    return null
  })
}

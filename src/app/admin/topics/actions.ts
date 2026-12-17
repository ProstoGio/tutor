'use server'
import { logError } from '@/lib/server/http'
import { AuthError, requireAdmin, type Session } from '@/lib/server/session'
import { deleteTopic, moveTopic, saveSubtopic, saveTopic, setTopicArchived, TopicError, type TopicKind } from '@/lib/server/topics-admin'

/* Admin-only actions on topics and subtopics. Every input is re-validated in topics-admin.ts. */

export type TopicActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

async function guarded<T>(context: string, run: (session: Session) => Promise<T>): Promise<TopicActionResult<T>> {
  try {
    const session = await requireAdmin()
    return { ok: true, data: await run(session) }
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, error: 'Your session has ended. Sign in again as the admin.' }
    if (error instanceof TopicError) return { ok: false, error: error.message }
    logError(`topics: ${context}`, error)
    return { ok: false, error: 'That didn’t save. Check your connection and try again.' }
  }
}

const text = (v: unknown) => (typeof v === 'string' ? v : '')
const kind = (v: unknown): TopicKind => (v === 'subtopic' ? 'subtopic' : 'topic')

export async function saveTopicAction(id: unknown, input: unknown) {
  return guarded('save topic', (s) => saveTopic(id === null ? null : text(id), input, s.email))
}

export async function saveSubtopicAction(topicId: unknown, id: unknown, input: unknown) {
  return guarded('save subtopic', (s) => saveSubtopic(text(topicId), id === null ? null : text(id), input, s.email))
}

export async function archiveTopicAction(k: unknown, id: unknown, archived: unknown) {
  return guarded('archive', async (s) => {
    await setTopicArchived(kind(k), text(id), archived === true, s.email)
    return null
  })
}

export async function moveTopicAction(k: unknown, id: unknown, step: unknown) {
  return guarded('move', async (s) => {
    await moveTopic(kind(k), text(id), step === -1 ? -1 : 1, s.email)
    return null
  })
}

export async function deleteTopicAction(k: unknown, id: unknown) {
  return guarded('delete', (s) => deleteTopic(kind(k), text(id), s.email))
}

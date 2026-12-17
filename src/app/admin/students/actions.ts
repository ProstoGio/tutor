'use server'
import type { Slot } from '@/lib/schedule'
import { logError } from '@/lib/server/http'
import { AuthError, requireAdmin, type Session } from '@/lib/server/session'
import { grantAdmin, removeStudent, revokeAdmin, saveSchedule, saveTutorNotes, StudentAdminError } from '@/lib/server/student-admin'

/* Admin-only actions on students and admins. Every input is re-validated in student-admin.ts. */

export type StudentActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

async function guarded<T>(context: string, run: (session: Session) => Promise<T>, mainOnly = false): Promise<StudentActionResult<T>> {
  try {
    const session = await requireAdmin()
    if (mainOnly && !session.isMainAdmin) return { ok: false, error: 'Only the main admin can add admins.' }
    return { ok: true, data: await run(session) }
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, error: 'Your session has ended. Sign in again as the admin.' }
    if (error instanceof StudentAdminError) return { ok: false, error: error.message }
    logError(`students: ${context}`, error)
    return { ok: false, error: 'That didn’t save. Check your connection and try again.' }
  }
}

const text = (v: unknown) => (typeof v === 'string' ? v : '')

export async function saveScheduleAction(uid: unknown, slots: unknown): Promise<StudentActionResult<Slot[]>> {
  return guarded('schedule', (s) => saveSchedule(text(uid), slots, s.email))
}

export async function saveTutorNotesAction(uid: unknown, notes: unknown): Promise<StudentActionResult<null>> {
  return guarded('notes', async (s) => {
    await saveTutorNotes(text(uid), notes, s.email)
    return null
  })
}

export async function removeStudentAction(uid: unknown): Promise<StudentActionResult<{ name: string }>> {
  return guarded('remove', (s) => removeStudent(text(uid), s.email))
}

export async function grantAdminAction(email: unknown): Promise<StudentActionResult<{ email: string; created: boolean }>> {
  return guarded('grant admin', (s) => grantAdmin(email, s.email), true)
}

/** Any admin may remove another added admin; the main admin can't be removed. */
export async function revokeAdminAction(uid: unknown, exit: unknown): Promise<StudentActionResult<{ email: string }>> {
  return guarded('revoke admin', (s) => revokeAdmin(uid, exit, s.email, s.uid))
}

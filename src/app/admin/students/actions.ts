'use server'
import type { Slot } from '@/lib/schedule'
import { logError } from '@/lib/server/http'
import { AuthError, requireAdmin, type Session } from '@/lib/server/session'
import { decideTwelfth, TransitionError } from '@/lib/server/grade-rollover'
import { grantAdmin, removeStudent, revokeAdmin, saveSchedule, saveTutorNotes, setAttending, StudentAdminError } from '@/lib/server/student-admin'

/* Admin-only actions on students and admins. Every input is re-validated in student-admin.ts. */

export type StudentActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

async function guarded<T>(context: string, run: (session: Session) => Promise<T>): Promise<StudentActionResult<T>> {
  try {
    const session = await requireAdmin()
    return { ok: true, data: await run(session) }
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, error: 'Your session has ended. Sign in again as the admin.' }
    if (error instanceof StudentAdminError || error instanceof TransitionError) return { ok: false, error: error.message }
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
  return guarded('grant admin', (s) => grantAdmin(email, s.email))
}

/** Any admin may remove any other admin, the main admin included (uid 'main'). */
export async function revokeAdminAction(uid: unknown, exit: unknown): Promise<StudentActionResult<{ email: string }>> {
  return guarded('revoke admin', (s) => revokeAdmin(uid, exit, s.email, s.uid))
}

/** Confirms (approve: true) or declines a student's move from 11th to 12th grade. */
export async function decideTwelfthAction(uid: unknown, approve: unknown): Promise<StudentActionResult<{ grade: number }>> {
  return guarded('grade 12', (s) => decideTwelfth(uid, approve === true, s.email))
}

/** Switches a student between attending and no longer attending. */
export async function setAttendingAction(uid: unknown, attending: unknown): Promise<StudentActionResult<null>> {
  return guarded('attending', async (s) => {
    await setAttending(text(uid), attending === true, s.email)
    return null
  })
}

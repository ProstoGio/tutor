import 'server-only'
import { FieldValue } from 'firebase-admin/firestore'
import { db } from './firebase'
import { toStudentProfile } from './students'
import type { StudentProfile } from '../schema'
import type { CalendarSettings } from '../school-year'

/* Admin reads and writes. Every caller must have passed requireAdmin()/adminPage() first. */

/** All students, newest first. One read per student; fine for a single tutor's roster. */
export async function listStudents(): Promise<StudentProfile[]> {
  const snap = await db().collection('users').where('role', '==', 'student').get()
  return snap.docs
    .map((d) => toStudentProfile(d.id, d.data()))
    .filter((s): s is StudentProfile => s !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** Saves the calendar settings and records who changed what, in one transaction. */
export async function saveCalendarSettings(next: CalendarSettings, actor: string): Promise<void> {
  const ref = db().doc('appSettings/global')
  const log = db().collection('adminAuditLogs').doc()
  await db().runTransaction(async (tx) => {
    const before = (await tx.get(ref)).data() ?? {}
    tx.set(ref, { ...next, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor }, { merge: true })
    tx.create(log, {
      action: 'settings.calendar',
      actor,
      target: 'appSettings/global',
      before: { summerStart: before.summerStart ?? null, summerEnd: before.summerEnd ?? null, semesterTwoStart: before.semesterTwoStart ?? null },
      after: next,
      at: FieldValue.serverTimestamp(),
    })
  })
}

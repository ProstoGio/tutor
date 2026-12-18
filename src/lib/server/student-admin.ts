import 'server-only'
import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { z } from 'zod'
import { scheduleSchema, type Slot } from '../schedule'
import { isSchoolYearId, schoolYearOf, type SchoolYearId } from '../school-year'
import { countQuizAttempts } from './admin-quizzes'
import { adminAuth, db } from './firebase'
import { adminEmail, mainAdminRevoked } from './session'

/* The tutor's tools for one student (schedule, private notes, removal) and for co-admins.
   Every caller must have passed requireAdmin()/adminPage() first.

   users/{uid}.schedule              weekly lessons — the student sees these
   users/{uid}/private/tutor         { firstLessonOn, yearStarts{yearId: day}, notes } — tutor only
   admins/{uid}                      { email, grantedBy, grantedAt } — extra admins (the main one is ADMIN_EMAIL)
   adminSettings/main                { revoked, by, at } — set when an admin removes the main admin
   Every admin can add admins and remove any admin but themself, the main admin included. */

export class StudentAdminError extends Error {}

const UID = /^[A-Za-z0-9]{1,128}$/
const DAY = /^\d{4}-\d{2}-\d{2}$/
const iso = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : null)

function audit(tx: FirebaseFirestore.Transaction | FirebaseFirestore.WriteBatch, entry: Record<string, unknown>) {
  tx.create(db().collection('adminAuditLogs').doc(), { ...entry, at: FieldValue.serverTimestamp() })
}

async function studentDoc(uid: string) {
  if (!UID.test(uid)) throw new StudentAdminError('Unknown student')
  const ref = db().doc(`users/${uid}`)
  const d = (await ref.get()).data()
  if (!d || d.role !== 'student') throw new StudentAdminError('This student no longer exists.')
  return { ref, d }
}

/* ---------- schedule ---------- */

export async function saveSchedule(uid: string, raw: unknown, actor: string): Promise<Slot[]> {
  const parsed = scheduleSchema.safeParse(raw)
  if (!parsed.success) throw new StudentAdminError(parsed.error.issues[0]?.message ?? 'Check the lesson times.')
  const { ref, d } = await studentDoc(uid)
  const batch = db().batch()
  batch.update(ref, { schedule: parsed.data, scheduleUpdatedAt: FieldValue.serverTimestamp() })
  audit(batch, { action: 'student.schedule', actor, target: `users/${uid}`, before: d.schedule ?? [], after: parsed.data })
  await batch.commit()
  return parsed.data
}

/* ---------- private notes (tutor only) ---------- */

export interface TutorNotes {
  /** First lesson ever with the tutor. */
  firstLessonOn: string
  /** The day lessons started in each school year (keyed "2026-2027"). */
  yearStarts: Record<SchoolYearId, string>
  notes: string
  updatedAt: string | null
}

export const tutorNotesSchema = z.object({
  firstLessonOn: z.union([z.literal(''), z.string().regex(DAY, 'Pick a date')]),
  yearStarts: z
    .record(z.string(), z.union([z.literal(''), z.string().regex(DAY, 'Pick a date')]))
    .refine((r) => Object.keys(r).every(isSchoolYearId), 'Unknown school year')
    .refine((r) => Object.entries(r).every(([y, day]) => !day || schoolYearOf(day) === y), 'A start date has to fall inside its school year'),
  notes: z.string().trim().max(5000, 'Keep notes under 5000 characters'),
})

export async function readTutorNotes(uid: string): Promise<TutorNotes> {
  const d = UID.test(uid) ? (await db().doc(`users/${uid}/private/tutor`).get()).data() : undefined
  const yearStarts: Record<string, string> = {}
  for (const [y, day] of Object.entries(d?.yearStarts ?? {})) if (isSchoolYearId(y) && typeof day === 'string' && DAY.test(day)) yearStarts[y] = day
  return {
    firstLessonOn: typeof d?.firstLessonOn === 'string' && DAY.test(d.firstLessonOn) ? d.firstLessonOn : '',
    yearStarts,
    notes: typeof d?.notes === 'string' ? d.notes : '',
    updatedAt: iso(d?.updatedAt),
  }
}

export async function saveTutorNotes(uid: string, raw: unknown, actor: string): Promise<void> {
  const parsed = tutorNotesSchema.safeParse(raw)
  if (!parsed.success) throw new StudentAdminError(parsed.error.issues[0]?.message ?? 'Check the dates.')
  await studentDoc(uid)
  const yearStarts = Object.fromEntries(Object.entries(parsed.data.yearStarts).filter(([, d]) => d))
  const batch = db().batch()
  batch.set(db().doc(`users/${uid}/private/tutor`), { ...parsed.data, yearStarts, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor })
  audit(batch, { action: 'student.notes', actor, target: `users/${uid}/private/tutor` })
  await batch.commit()
}

/* ---------- attending or not ---------- */

/** Marks a student as no longer attending ('graduated': hidden unless filtered, no new quizzes)
 *  or as attending again. 12th graders become not attending by themselves on 1 September. */
export async function setAttending(uid: string, attending: boolean, actor: string): Promise<void> {
  const { ref, d } = await studentDoc(uid)
  const status = attending ? 'active' : 'graduated'
  if ((d.status ?? 'active') === status) return
  const batch = db().batch()
  batch.update(ref, { status })
  audit(batch, { action: attending ? 'student.attending' : 'student.not-attending', actor, target: `users/${uid}`, before: { status: d.status ?? 'active' } })
  await batch.commit()
}

/* ---------- removing a student ---------- */

/** Deletes the student's sign-in account and everything Tutor stores about them: profile, contact
 *  details, notes, years, activity and quiz attempts. Irreversible; the audit log keeps who and when. */
export async function removeStudent(uid: string, actor: string): Promise<{ name: string }> {
  const { ref, d } = await studentDoc(uid)
  if ((await db().doc(`admins/${uid}`).get()).exists) throw new StudentAdminError('This account is an admin. Remove its admin rights first.')
  const name = `${d.name ?? ''} ${d.surname ?? ''}`.trim()

  // Sign-in first: once it is gone they can't start anything new while the data is removed.
  try {
    await (await adminAuth()).deleteUser(uid)
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error
  }
  const attempts = await db().collection('quizAttempts').where('uid', '==', uid).get()
  const writer = db().bulkWriter()
  for (const a of attempts.docs) void writer.delete(a.ref)
  await writer.close()
  await db().recursiveDelete(ref)

  // Their attempts no longer count on the quizzes they took (so an unused quiz can be deleted again).
  const batch = db().batch()
  const quizIds = [...new Set(attempts.docs.map((a) => a.data().quizId).filter((q): q is string => typeof q === 'string' && q.length > 0))]
  const quizzes = quizIds.length ? await db().getAll(...quizIds.map((q) => db().doc(`quizzes/${q}`))) : []
  for (const q of quizzes) {
    if (q.exists) batch.update(q.ref, { attemptCount: await countQuizAttempts(q.id) })
  }
  audit(batch, { action: 'student.remove', actor, target: `users/${uid}`, before: { name, email: d.email ?? '', grade: d.grade ?? null, attempts: attempts.size } })
  await batch.commit()
  return { name }
}

/* ---------- admins ---------- */

export interface AdminRow {
  uid: string | null
  email: string
  main: boolean
  grantedBy: string
  grantedAt: string | null
}

export async function listAdmins(): Promise<AdminRow[]> {
  const [snap, revoked] = await Promise.all([db().collection('admins').get(), mainAdminRevoked()])
  const main = revoked ? null : adminEmail()
  const extra = snap.docs
    .map((d) => ({ uid: d.id, email: String(d.data().email ?? ''), main: false, grantedBy: String(d.data().grantedBy ?? ''), grantedAt: iso(d.data().grantedAt) }))
    .sort((a, b) => (a.grantedAt ?? '').localeCompare(b.grantedAt ?? ''))
  return main ? [{ uid: null, email: main, main: true, grantedBy: '', grantedAt: null }, ...extra] : extra
}

const emailSchema = z.string().trim().toLowerCase().email('Enter an email address').max(254)

/** Gives admin rights to the account with this email, creating a password-less sign-in account if
 *  there is none (they set a password with "Forgot password"). Student accounts are refused, so a
 *  student's data never mixes with an admin's. Adding the main admin's address again (after it was
 *  removed) gives it back its access. */
export async function grantAdmin(rawEmail: unknown, actor: string): Promise<{ email: string; created: boolean }> {
  const parsed = emailSchema.safeParse(rawEmail)
  if (!parsed.success) throw new StudentAdminError(parsed.error.issues[0]?.message ?? 'Enter an email address')
  const email = parsed.data
  if (email === adminEmail()) {
    const ref = db().doc('adminSettings/main')
    await db().runTransaction(async (tx) => {
      if ((await tx.get(ref)).data()?.revoked !== true) throw new StudentAdminError('That’s already the main admin.')
      tx.set(ref, { revoked: false, by: actor, at: FieldValue.serverTimestamp() })
      audit(tx, { action: 'admin.restoreMain', actor, target: 'adminSettings/main', after: { email } })
    })
    return { email, created: false }
  }

  const auth = await adminAuth()
  let uid: string
  let created = false
  try {
    uid = (await auth.getUserByEmail(email)).uid
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error
    uid = (await auth.createUser({ email })).uid
    created = true
  }

  const ref = db().doc(`admins/${uid}`)
  await db().runTransaction(async (tx) => {
    const [user, existing] = await Promise.all([tx.get(db().doc(`users/${uid}`)), tx.get(ref)])
    if (existing.exists) throw new StudentAdminError('This person is already an admin.')
    if (user.exists) throw new StudentAdminError('This email belongs to a student account. Use a different email for admin access.')
    tx.create(ref, { email, grantedBy: actor, grantedAt: FieldValue.serverTimestamp() })
    audit(tx, { action: 'admin.grant', actor, target: `admins/${uid}`, after: { email } })
  })
  return { email, created }
}

/** How an admin leaves: 'student' keeps their sign-in account, so next time they sign in they fill in
 *  their student details and use Tutor as a student; 'remove' deletes the sign-in account too. */
export type AdminExit = 'student' | 'remove'

/** Takes away an admin's rights. Any admin may do this to any other admin, the main admin included
 *  (uid 'main': its address lives in the server settings, so its access is switched off instead and
 *  it can only be removed, not made a student). Nobody can do it to themself. */
export async function revokeAdmin(uid: unknown, exit: unknown, actor: string, actorUid: string): Promise<{ email: string }> {
  if (uid === 'main') return revokeMainAdmin(exit, actor)
  if (typeof uid !== 'string' || !UID.test(uid)) throw new StudentAdminError('Unknown admin')
  if (exit !== 'student' && exit !== 'remove') throw new StudentAdminError('Choose what happens to this account.')
  if (uid === actorUid) throw new StudentAdminError('You can’t remove your own admin rights.')
  const auth = await adminAuth()
  const account = await auth.getUser(uid).catch(() => null)
  if (account?.email && account.email.toLowerCase() === adminEmail()) return revokeMainAdmin(exit, actor)

  const ref = db().doc(`admins/${uid}`)
  let email = ''
  await db().runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data()
    if (!d) throw new StudentAdminError('This person is no longer an admin.')
    email = String(d.email ?? '')
    tx.delete(ref)
    audit(tx, { action: exit === 'remove' ? 'admin.remove' : 'admin.toStudent', actor, target: `admins/${uid}`, before: { email } })
  })

  try {
    // Either way their open sessions end now, not at the next request's check.
    if (exit === 'remove') await auth.deleteUser(uid)
    else await auth.revokeRefreshTokens(uid)
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error
  }
  return { email }
}

async function revokeMainAdmin(exit: unknown, actor: string): Promise<{ email: string }> {
  const email = adminEmail()
  if (!email) throw new StudentAdminError('Unknown admin')
  if (actor.toLowerCase() === email) throw new StudentAdminError('You can’t remove your own admin rights.')
  if (exit !== 'remove') throw new StudentAdminError('The main admin can’t become a student. Remove their access instead.')
  const ref = db().doc('adminSettings/main')
  await db().runTransaction(async (tx) => {
    if ((await tx.get(ref)).data()?.revoked === true) throw new StudentAdminError('This person is no longer an admin.')
    tx.set(ref, { revoked: true, by: actor, at: FieldValue.serverTimestamp() })
    audit(tx, { action: 'admin.revokeMain', actor, target: 'adminSettings/main', before: { email } })
  })
  // Their sign-in account stays (adding the address again restores access); open sessions end now.
  try {
    const auth = await adminAuth()
    await auth.revokeRefreshTokens((await auth.getUserByEmail(email)).uid)
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error
  }
  return { email }
}

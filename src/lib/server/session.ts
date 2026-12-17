import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { adminAuth, db, firebaseConfigured } from './firebase'
import type { StudentProfile } from '../schema'
import { currentSchoolYear } from '../school-year'
import { rollStudent } from './grade-rollover'
import { logError } from './http'
import { readStudentProfile, toStudentProfile } from './students'

export const SESSION_COOKIE = 'tutor_session'
export const SESSION_DAYS = 7

export interface Session {
  uid: string
  email: string
  emailVerified: boolean
  isAdmin: boolean
  /** The ADMIN_EMAIL account (unless another admin removed its access). */
  isMainAdmin: boolean
}

/** The one admin. Compared case-insensitively; set only in server environment variables. */
export function adminEmail(): string | null {
  const v = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  return v || null
}

/** The main admin = the verified owner of ADMIN_EMAIL. Nothing the browser sends can make someone admin. */
export function isAdminIdentity(email: string | undefined, emailVerified: boolean | undefined): boolean {
  const admin = adminEmail()
  return Boolean(admin && email && emailVerified && email.toLowerCase() === admin)
}

/** Another admin can take the main admin's access away: adminSettings/main { revoked: true }
 *  (written only by the server). Adding the ADMIN_EMAIL address again as an admin gives it back. */
export async function mainAdminRevoked(): Promise<boolean> {
  return (await db().doc('adminSettings/main').get()).data()?.revoked === true
}

/** The main admin (unless removed), or an account an admin added (admins/{uid}, written only by the server). */
export async function isAdminUser(uid: string, email: string | undefined, emailVerified: boolean | undefined): Promise<boolean> {
  if (isAdminIdentity(email, emailVerified)) return !(await mainAdminRevoked())
  return (await db().doc(`admins/${uid}`).get()).exists
}

/** The signed-in user, or null. Verifies the cookie (including revocation) once per request
 *  (React cache dedupes the layout's and the page's calls). */
export const getSession = cache(async function getSession(): Promise<Session | null> {
  if (!firebaseConfigured()) return null
  const value = (await cookies()).get(SESSION_COOKIE)?.value
  if (!value) return null
  try {
    const decoded = await (await adminAuth()).verifySessionCookie(value, true)
    const email = decoded.email ?? ''
    const emailVerified = decoded.email_verified === true
    const isAdmin = await isAdminUser(decoded.uid, email, emailVerified)
    const isMainAdmin = isAdmin && isAdminIdentity(email, emailVerified)
    return { uid: decoded.uid, email, emailVerified, isAdmin, isMainAdmin }
  } catch {
    return null
  }
})

export class AuthError extends Error {
  constructor(public readonly reason: 'signed-out' | 'forbidden' | 'no-profile') {
    super(reason)
  }
}

/** For Server Actions and route handlers. */
export async function requireAdmin(): Promise<Session> {
  const session = await getSession()
  if (!session) throw new AuthError('signed-out')
  if (!session.isAdmin) throw new AuthError('forbidden')
  return session
}

/** The student's profile, moved into the current school year first if 1 September has passed
 *  since they were last here (the nightly job does the same for everyone; whichever runs first wins). */
async function currentProfile(uid: string): Promise<StudentProfile | null> {
  const profile = await readStudentProfile(uid)
  if (!profile || profile.currentYearId >= currentSchoolYear()) return profile
  try {
    await rollStudent(uid)
  } catch (error) {
    logError('rollover: on visit', error)
    return profile
  }
  const fresh = await db().doc(`users/${uid}`).get()
  return fresh.exists ? toStudentProfile(uid, fresh.data()!) : null
}

export async function requireStudent(): Promise<{ session: Session; profile: StudentProfile }> {
  const session = await getSession()
  if (!session) throw new AuthError('signed-out')
  if (session.isAdmin) throw new AuthError('forbidden')
  const profile = await currentProfile(session.uid)
  if (!profile) throw new AuthError('no-profile')
  return { session, profile }
}

/* ---------- page guards (redirect instead of throwing) ---------- */

export async function studentPage(): Promise<{ session: Session; profile: StudentProfile }> {
  await connection()
  if (!firebaseConfigured()) redirect('/setup')
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.isAdmin) redirect('/admin')
  const profile = await currentProfile(session.uid)
  if (!profile) redirect('/register/finish')
  return { session, profile }
}

export async function adminPage(): Promise<Session> {
  await connection()
  if (!firebaseConfigured()) redirect('/setup')
  const session = await getSession()
  if (!session) redirect('/login')
  if (!session.isAdmin) redirect('/app')
  return session
}

/** Used by the session route: does a student profile exist for this uid? */
export async function hasStudentProfile(uid: string): Promise<boolean> {
  return (await db().doc(`users/${uid}`).get()).exists
}

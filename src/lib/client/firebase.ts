'use client'
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, inMemoryPersistence, setPersistence, type Auth } from 'firebase/auth'

/* Browser Firebase is used only for identity: sign in, sign up, password reset, email verification.
   The session then lives in an httpOnly cookie and all data access happens on the server. */

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
}

export const clientFirebaseConfigured = () => Boolean(config.apiKey && config.authDomain && config.projectId)

let auth: Auth | null = null

export async function clientAuth(): Promise<Auth> {
  if (!auth) {
    const app = getApps()[0] ?? initializeApp(config)
    auth = getAuth(app)
    await setPersistence(auth, inMemoryPersistence)
  }
  return auth
}

/** Plain-language messages for Firebase Auth error codes. */
export function authErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code ?? ''
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'That email and password don’t match an account.'
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Sign in instead.'
    case 'auth/weak-password':
      return 'Choose a stronger password: at least 8 characters with a letter and a number.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes, or reset your password.'
    case 'auth/network-request-failed':
      return 'No connection to the sign-in service. Check your internet and try again.'
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact your tutor.'
    default:
      return 'Sign-in didn’t work. Try again in a moment.'
  }
}

import 'server-only'
import { setDefaultResultOrder } from 'node:dns'
import { cert, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app'
import type { Auth } from 'firebase-admin/auth'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'

/* Firebase Admin SDK, server only. Firestore rules deny all browser access, so this is the only way
   to the data — which also means every caller must check permissions itself (see session.ts). */

// On networks with broken IPv6, Google API calls can stall for minutes when IPv6 is tried first.
setDefaultResultOrder('ipv4first')

export const firebaseConfigured = () => Boolean(process.env.FIREBASE_SERVICE_ACCOUNT?.trim())

export function readServiceAccount(): ServiceAccount {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim()
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set. See README → "Environment".')
  // Accept the JSON as-is, or base64-encoded.
  const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')
  let parsed: { project_id?: string; client_email?: string; private_key?: string }
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not the service-account JSON (or its base64). See README → "Environment".')
  }
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email or private_key.')
  }
  return { projectId: parsed.project_id, clientEmail: parsed.client_email, privateKey: parsed.private_key }
}

let firestore: Firestore | null = null

function app(): App {
  return getApps()[0] ?? initializeApp({ credential: cert(readServiceAccount()) })
}

export function db(): Firestore {
  if (!firestore) {
    firestore = getFirestore(app())
    firestore.settings({ ignoreUndefinedProperties: true })
  }
  return firestore
}

/** Loaded lazily, as in Mirabelle: keeps the auth library off render paths that don't need it. */
export async function adminAuth(): Promise<Auth> {
  const { getAuth } = await import('firebase-admin/auth')
  return getAuth(app())
}

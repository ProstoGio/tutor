/* Shared setup for maintenance scripts (run with tsx and .env.local). */

import { setDefaultResultOrder } from 'node:dns'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

setDefaultResultOrder('ipv4first')

function init() {
  if (getApps().length) return getApps()[0]
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim()
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is missing. See .env.example.')
  const sa = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'))
  return initializeApp({ credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key }) })
}

export const scriptDb = () => getFirestore(init())
export const scriptAuth = () => getAuth(init())

export function runScript(main: () => Promise<void>) {
  // Network calls to Google can occasionally stall; never hang forever.
  setTimeout(() => {
    console.error('\nNo response from Firebase after 2 minutes. Check your internet connection and .env.local.')
    process.exit(1)
  }, 120_000).unref()

  main()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error)
      process.exit(1)
    })
}

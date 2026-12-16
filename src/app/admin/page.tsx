import type { Metadata } from 'next'
import { SignOutButton } from '@/components/auth/SignOutButton'
import { Logo } from '@/components/brand'
import { PageHeader } from '@/components/ui/State'
import { db } from '@/lib/server/firebase'
import { adminPage } from '@/lib/server/session'

export const metadata: Metadata = { title: 'Admin' }

/* Foundation version: proves the admin check end to end with real counts from Firestore.
   The admin panel (quizzes, students, requests, settings) replaces this in the next phases. */
export default async function AdminHome() {
  const session = await adminPage()
  const [students, topics] = await Promise.all([
    db().collection('users').where('role', '==', 'student').count().get(),
    db().collection('topics').count().get(),
  ])
  return (
    <main id="main" style={{ maxWidth: '48rem', margin: '0 auto', padding: 'var(--s-6) var(--s-5)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--s-7)' }}>
        <Logo href="/admin" />
        <SignOutButton />
      </div>
      <PageHeader title="Admin" description={`Signed in as ${session.email}`} />
      <dl style={{ display: 'flex', gap: 'var(--s-7)', margin: 0 }}>
        <div>
          <dt style={{ color: 'var(--graphite)' }}>Registered students</dt>
          <dd className="num serif" style={{ margin: 0, fontSize: 'var(--t-3xl)' }}>{students.data().count}</dd>
        </div>
        <div>
          <dt style={{ color: 'var(--graphite)' }}>Topics</dt>
          <dd className="num serif" style={{ margin: 0, fontSize: 'var(--t-3xl)' }}>{topics.data().count}</dd>
        </div>
      </dl>
    </main>
  )
}

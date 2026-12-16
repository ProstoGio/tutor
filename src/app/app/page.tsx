import type { Metadata } from 'next'
import { SignOutButton } from '@/components/auth/SignOutButton'
import { Logo, StudentAvatar } from '@/components/brand'
import { Alert, PageHeader } from '@/components/ui/State'
import { schoolYearLabel } from '@/lib/school-year'
import { studentPage } from '@/lib/server/session'

export const metadata: Metadata = { title: 'Your profile' }

/* Foundation version: proves the session, the role check and the stored profile end to end.
   The profile, activity calendar and statistics replace this in the next phase. */
export default async function StudentHome() {
  const { session, profile } = await studentPage()
  return (
    <main id="main" style={{ maxWidth: '48rem', margin: '0 auto', padding: 'var(--s-6) var(--s-5)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--s-7)' }}>
        <Logo href="/app" />
        <SignOutButton />
      </div>
      <PageHeader title={`${profile.name} ${profile.surname}`} description={`Grade ${profile.grade}, school year ${schoolYearLabel(profile.currentYearId)}`} />
      <div style={{ display: 'flex', gap: 'var(--s-4)', alignItems: 'center', marginBottom: 'var(--s-5)' }}>
        <StudentAvatar size={64} label="Student avatar" />
        <p style={{ color: 'var(--graphite)' }}>{session.email}</p>
      </div>
      {!session.emailVerified && <Alert tone="info">Check your inbox for a link to verify your email address.</Alert>}
    </main>
  )
}

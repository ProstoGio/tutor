import type { Metadata } from 'next'
import { ProfileView } from '@/components/profile/ProfileView'
import { Alert } from '@/components/ui/State'
import { currentSchoolYear, isSchoolYearId, schoolYearRange, schoolYearStart, tbilisiDay } from '@/lib/school-year'
import { readCalendarSettings, readProfileYear } from '@/lib/server/profile'
import { studentPage } from '@/lib/server/session'
import '@/components/profile/profile.css'

export const metadata: Metadata = { title: 'Your profile' }

/* The student's activity centre. ?year=2025-2026 picks the school year; anything outside the years
   this student has been on Tutor falls back to the current one. */
export default async function StudentHome({ searchParams }: { searchParams: Promise<{ year?: string | string[] }> }) {
  const { session, profile } = await studentPage()
  const now = new Date()
  const current = currentSchoolYear(now)
  const first = isSchoolYearId(profile.joinedYearId) && schoolYearStart(profile.joinedYearId) <= schoolYearStart(current) ? profile.joinedYearId : current
  const years = schoolYearRange(first, current)

  const asked = (await searchParams).year
  const yearId = typeof asked === 'string' && years.includes(asked) ? asked : current

  const [settings, year] = await Promise.all([readCalendarSettings(), readProfileYear(session.uid, yearId)])

  return (
    <main id="main" className="app-main">
      {!session.emailVerified && (
        <div className="container profile__notice">
          <Alert tone="info">Check your inbox for a link to verify your email address.</Alert>
        </div>
      )}
      <ProfileView
        person={{ name: profile.name, surname: profile.surname, email: profile.email, grade: profile.grade }}
        years={years}
        yearId={yearId}
        yearGrade={year.grade}
        isCurrentYear={yearId === current}
        settings={settings}
        today={tbilisiDay(now)}
        activity={year.activity}
      />
    </main>
  )
}

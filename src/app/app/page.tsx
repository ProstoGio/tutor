import { ProfileView } from '@/components/profile/ProfileView'
import { ScheduleCard } from '@/components/profile/ScheduleCard'
import { TwelfthPrompt } from '@/components/profile/TwelfthPrompt'
import { Alert } from '@/components/ui/State'
import { currentSchoolYear, pickYear, profileYears, tbilisiDay } from '@/lib/school-year'
import { twelfthState } from '@/lib/server/grade-rollover'
import { readCalendarSettings, readProfileYear } from '@/lib/server/profile'
import { getT, titled } from '@/lib/server/prefs'
import { studentPage } from '@/lib/server/session'
import '@/components/profile/profile.css'

export const generateMetadata = () => titled('Your profile')

/* The student's activity centre. ?year=2025-2026 picks the school year; anything outside the years
   this student has been on Tutor falls back to the current one. */
export default async function StudentHome({ searchParams }: { searchParams: Promise<{ year?: string | string[] }> }) {
  const { session, profile } = await studentPage()
  const now = new Date()
  const current = currentSchoolYear(now)
  const years = profileYears(profile.joinedYearId, current)
  const yearId = pickYear(years, (await searchParams).year, current)

  const [settings, year, t, twelfth] = await Promise.all([
    readCalendarSettings(),
    readProfileYear(session.uid, yearId),
    getT(),
    twelfthState(session.uid, profile.status, current),
  ])

  return (
    <main id="main" className="app-main">
      {!session.emailVerified && (
        <div className="container profile__notice">
          <Alert tone="info">{t('Check your inbox for a link to verify your email address.')}</Alert>
        </div>
      )}
      {twelfth && (
        <div className="container">
          <TwelfthPrompt state={twelfth} />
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
        aside={<ScheduleCard slots={profile.schedule} t={t} />}
      />
    </main>
  )
}

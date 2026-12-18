import { getPrefs, titled } from '@/lib/server/prefs'
import { makeT } from '@/lib/i18n'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Cake, Mail, Phone } from 'lucide-react'
import { AttemptList } from '@/components/admin/AttemptList'
import { AttendingSwitch, RemoveStudent, ScheduleEditor, TutorNotesForm } from '@/components/admin/StudentTools'
import { TwelfthDecision } from '@/components/admin/TwelfthDecision'
import { ProfileView } from '@/components/profile/ProfileView'
import { formatDayShort } from '@/lib/activity'
import { currentSchoolYear, pickYear, profileYears, tbilisiDay } from '@/lib/school-year'
import { listStudentAttempts } from '@/lib/server/admin-attempts'
import { twelfthState } from '@/lib/server/grade-rollover'
import { readCalendarSettings, readProfileYear } from '@/lib/server/profile'
import { adminPage } from '@/lib/server/session'
import { readTutorNotes } from '@/lib/server/student-admin'
import { readContact, readStudentProfile } from '@/lib/server/students'
import '@/components/profile/profile.css'

export const generateMetadata = () => titled('Student')

/* The tutor's view of one student: the same activity centre the student sees, plus private
   contact details that only the admin can read. */
export default async function AdminStudentPage({
  params,
  searchParams,
}: {
  params: Promise<{ uid: string }>
  searchParams: Promise<{ year?: string | string[] }>
}) {
  await adminPage()
  const { uid } = await params
  if (!/^[A-Za-z0-9]{1,128}$/.test(uid)) notFound()
  const profile = await readStudentProfile(uid)
  if (!profile) notFound()

  const now = new Date()
  const current = currentSchoolYear(now)
  const years = profileYears(profile.joinedYearId, current)
  const yearId = pickYear(years, (await searchParams).year, current)
  const [settings, year, contact, attempts, notes, twelfth] = await Promise.all([
    readCalendarSettings(),
    readProfileYear(uid, yearId),
    readContact(uid),
    listStudentAttempts(uid),
    readTutorNotes(uid),
    twelfthState(uid, profile.status, current),
  ])
  const { lang } = await getPrefs()
  const t = makeT(lang)

  return (
    <main id="main" className="app-main">
      <div className="container">
        <Link href="/admin/students" className="admin-link admin-back">
          <ArrowLeft size={16} aria-hidden="true" /> {t('All students')}
        </Link>
        {twelfth && <TwelfthDecision uid={uid} name={`${profile.name} ${profile.surname}`} requested={twelfth === 'pending'} />}
      </div>
      <ProfileView
        viewer="admin"
        person={{ name: profile.name, surname: profile.surname, email: profile.email, grade: profile.grade }}
        years={years}
        yearId={yearId}
        yearGrade={year.grade}
        isCurrentYear={yearId === current}
        settings={settings}
        today={tbilisiDay(now)}
        activity={year.activity}
        aside={
          <section className="contact" aria-label={t('Private contact details')}>
            <p className="contact__title">{t('Private, only you can see this')}</p>
            <ul className="contact__list">
              <li>
                <Mail size={16} aria-hidden="true" /> <a href={`mailto:${profile.email}`}>{profile.email}</a>
              </li>
              <li>
                <Phone size={16} aria-hidden="true" />{' '}
                {contact?.phone ? <a href={`tel:${contact.phone.replace(/\s/g, '')}`}>{contact.phone}</a> : t('No phone saved')}
              </li>
              <li>
                <Cake size={16} aria-hidden="true" /> {contact?.dateOfBirth ? t('Born {date}', { date: `${formatDayShort(contact.dateOfBirth, lang)} ${contact.dateOfBirth.slice(0, 4)}` }) : t('No date of birth saved')}
              </li>
            </ul>
          </section>
        }
      />
      <div className="container tools">
        <ScheduleEditor uid={uid} initial={profile.schedule} name={profile.name} />
        <TutorNotesForm
          uid={uid}
          initial={{ firstLessonOn: notes.firstLessonOn, yearStarts: notes.yearStarts, notes: notes.notes }}
          years={years}
          settings={settings}
        />
      </div>
      <div className="container">
        <section className="admin-card att-section" aria-labelledby="attempts-title">
          <h2 className="admin-card__title" id="attempts-title">
            {t('Quiz attempts')}
          </h2>
          <p className="att-section__lede">{t('Open one to see the answers, mark written ones, or reopen the quiz.')}</p>
          {attempts.length ? (
            <AttemptList rows={attempts} from="student" />
          ) : (
            <p className="admin-empty">{t('No quizzes taken yet.')}</p>
          )}
        </section>
        <AttendingSwitch uid={uid} attending={profile.status !== 'graduated'} />
        <RemoveStudent uid={uid} name={`${profile.name} ${profile.surname}`} />
      </div>
    </main>
  )
}

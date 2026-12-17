import { makeT } from '@/lib/i18n'
import { getPrefs, titled } from '@/lib/server/prefs'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { StudentAvatar } from '@/components/brand'
import { GradeRequests } from '@/components/admin/TwelfthDecision'
import { GlowCard } from '@/components/motion/GlowCard'
import { Reveal, RevealGroup, RevealItem } from '@/components/motion/Reveal'
import { formatDayLong, formatMonthDay, plural } from '@/lib/activity'
import { lessonGroups, lessonState, tbilisiMinutes, WEEKDAYS } from '@/lib/schedule'
import { currentSchoolYear, GRADES, schoolYearLabel, tbilisiDay, weekdayMon0 } from '@/lib/school-year'
import { listStudents } from '@/lib/server/admin'
import { countMarkingQueue } from '@/lib/server/admin-attempts'
import { pendingRequests } from '@/lib/server/grade-rollover'
import { readCalendarSettings } from '@/lib/server/profile'
import { adminPage } from '@/lib/server/session'

export const generateMetadata = () => titled('Admin')

/* The tutor's overview: real counts from Firestore, nothing estimated. */
export default async function AdminHome() {
  await adminPage()
  const [roster, settings, toMark, requests, { lang }] = await Promise.all([listStudents(), readCalendarSettings(), countMarkingQueue(), pendingRequests(), getPrefs()])
  // Graduated students are kept (their history stays) but left out of the overview; the Students page shows them on request.
  const students = roster.filter((s) => s.status !== 'graduated')
  const t = makeT(lang)
  const year = currentSchoolYear()
  const newThisYear = students.filter((s) => s.joinedYearId === year).length
  const byGrade = GRADES.map((g) => ({ grade: g, count: students.filter((s) => s.grade === g).length }))
  const maxGrade = Math.max(1, ...byGrade.map((g) => g.count))
  const today = tbilisiDay()
  const groups = lessonGroups(students, today)
  const studentsToday = groups.reduce((n, g) => n + g.people.length, 0)
  const nowMin = tbilisiMinutes()

  return (
    <main id="main" className="app-main">
      <div className="container admin">
        <Reveal className="admin__head">
          <h1 className="admin__title">{t('Overview')}</h1>
          <p className="admin__lede">{t('School year {year}', { year: schoolYearLabel(year) })}</p>
        </Reveal>

        {requests.length > 0 && (
          <Reveal>
            <GradeRequests requests={requests} />
          </Reveal>
        )}

        <RevealGroup className="admin-tiles">
          <RevealItem>
            <GlowCard className="admin-tile">
              <p className="admin-tile__label">{t('Registered students')}</p>
              <p className="admin-tile__value num">{students.length}</p>
              <p className="admin-tile__note">{t('{n} joined in {year}', { n: newThisYear, year: schoolYearLabel(year) })}</p>
            </GlowCard>
          </RevealItem>
          <RevealItem>
            <GlowCard className="admin-tile">
              <p className="admin-tile__label">{t('Quizzes to mark')}</p>
              <p className="admin-tile__value num">{toMark}</p>
              <p className="admin-tile__note">{toMark ? t('Written answers waiting for your points') : t('Every written answer is marked')}</p>
              <Link href="/admin/marking" className="admin-tile__action">
                {toMark ? t('Mark answers') : t('Open marking')} <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </GlowCard>
          </RevealItem>
          <RevealItem>
            <GlowCard className="admin-tile">
              <p className="admin-tile__label">{t('Summer break')}</p>
              <p className="admin-tile__value admin-tile__value--text">
                {formatMonthDay(settings.summerStart, lang)} – {formatMonthDay(settings.summerEnd, lang)}
              </p>
              <Link href="/admin/settings" className="admin-tile__action">
                {t('Change in settings')} <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </GlowCard>
          </RevealItem>
          <RevealItem>
            <GlowCard className="admin-tile">
              <p className="admin-tile__label">{t('Semester two starts')}</p>
              <p className="admin-tile__value admin-tile__value--text">{formatMonthDay(settings.semesterTwoStart, lang)}</p>
              <p className="admin-tile__note">{t('Splits every student’s calendar')}</p>
            </GlowCard>
          </RevealItem>
        </RevealGroup>

        <Reveal>
          <GlowCard className="admin-card today">
            <div className="admin-card__bar">
              <div>
                <h2 className="admin-card__title">{t('Today’s lessons')}</h2>
                <p className="today__date">{formatDayLong(today, lang)}</p>
              </div>
              {groups.length > 0 && (
                <p className="today__count">
                  {t('{lessons} · {students}', { lessons: plural(groups.length, 'lesson', 'lessons', lang), students: plural(studentsToday, 'student', 'students', lang) })}
                </p>
              )}
            </div>
            {groups.length === 0 ? (
              <p className="admin-empty">
                {t('No lessons on {day}. Add lesson times on a student’s page and they show up here on the right days.', { day: t(WEEKDAYS[weekdayMon0(today)]) })}
              </p>
            ) : (
              <ol className="today__list">
                {groups.map((g) => {
                  const state = lessonState({ weekday: weekdayMon0(today), start: g.start, end: g.end }, nowMin)
                  return (
                    <li key={`${g.start}-${g.end}`} className="today__slot" data-state={state}>
                      <div className="today__when">
                        <span className="today__time num">
                          {g.start}
                          <span className="today__end">–{g.end}</span>
                        </span>
                        {state === 'now' && <span className="badge badge--green">{t('Now')}</span>}
                        {state === 'done' && <span className="badge">{t('Done')}</span>}
                      </div>
                      <ul className="today__people" aria-label={t('Students at {time}', { time: `${g.start}–${g.end}` })}>
                        {g.people.map((p) => (
                          <li key={p.uid}>
                            <Link href={`/admin/students/${p.uid}`} className="today__person" title={`${p.name} ${p.surname}`}>
                              <span className="today__name">
                                {p.name} {p.surname}
                              </span>
                              <span className="today__grade">{t('Grade {n}', { n: p.grade })}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </li>
                  )
                })}
              </ol>
            )}
          </GlowCard>
        </Reveal>

        <div className="admin-split">
          <Reveal>
            <GlowCard className="admin-card">
              <h2 className="admin-card__title">{t('Students by grade')}</h2>
              <ul className="grade-bars">
                {byGrade.map((g) => (
                  <li key={g.grade}>
                    <Link href={`/admin/students?grade=${g.grade}`} className="grade-bars__row">
                      <span className="grade-bars__label">{t('Grade {n}', { n: g.grade })}</span>
                      <span className="grade-bars__track" aria-hidden="true">
                        <span style={{ transform: `scaleX(${g.count / maxGrade})` }} />
                      </span>
                      <span className="grade-bars__count num">{g.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </GlowCard>
          </Reveal>

          <Reveal delay={0.06}>
            <GlowCard className="admin-card">
              <div className="admin-card__bar">
                <h2 className="admin-card__title">{t('Newest students')}</h2>
                <Link href="/admin/students" className="admin-link">
                  {t('All students')} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
              {students.length === 0 ? (
                <p className="admin-empty">{t('No students yet. They appear here as soon as they register.')}</p>
              ) : (
                <ul className="person-list">
                  {students.slice(0, 5).map((s) => (
                    <li key={s.uid}>
                      <Link href={`/admin/students/${s.uid}`} className="person">
                        <StudentAvatar size={36} />
                        <span className="person__text">
                          <span className="person__name" title={`${s.name} ${s.surname}`}>
                            {s.name} {s.surname}
                          </span>
                          <span className="person__meta">{s.email}</span>
                        </span>
                        <span className="badge badge--blue">{t('Grade {n}', { n: s.grade })}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </GlowCard>
          </Reveal>
        </div>
      </div>
    </main>
  )
}

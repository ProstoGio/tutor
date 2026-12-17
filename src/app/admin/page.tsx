import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { StudentAvatar } from '@/components/brand'
import { GlowCard } from '@/components/motion/GlowCard'
import { Reveal, RevealGroup, RevealItem } from '@/components/motion/Reveal'
import { formatDayLong, formatMonthDay } from '@/lib/activity'
import { lessonState, lessonsOn, tbilisiMinutes, WEEKDAYS } from '@/lib/schedule'
import { currentSchoolYear, GRADES, schoolYearLabel, tbilisiDay, weekdayMon0 } from '@/lib/school-year'
import { listStudents } from '@/lib/server/admin'
import { countMarkingQueue } from '@/lib/server/admin-attempts'
import { readCalendarSettings } from '@/lib/server/profile'
import { adminPage } from '@/lib/server/session'

export const metadata: Metadata = { title: 'Admin' }

/* The tutor's overview: real counts from Firestore, nothing estimated. */
export default async function AdminHome() {
  await adminPage()
  const [students, settings, toMark] = await Promise.all([listStudents(), readCalendarSettings(), countMarkingQueue()])
  const year = currentSchoolYear()
  const newThisYear = students.filter((s) => s.joinedYearId === year).length
  const byGrade = GRADES.map((g) => ({ grade: g, count: students.filter((s) => s.grade === g).length }))
  const maxGrade = Math.max(1, ...byGrade.map((g) => g.count))
  const today = tbilisiDay()
  const lessons = lessonsOn(students, today)
  const nowMin = tbilisiMinutes()

  return (
    <main id="main" className="app-main">
      <div className="container admin">
        <Reveal className="admin__head">
          <h1 className="admin__title">Overview</h1>
          <p className="admin__lede">School year {schoolYearLabel(year)}</p>
        </Reveal>

        <RevealGroup className="admin-tiles">
          <RevealItem>
            <GlowCard className="admin-tile">
              <p className="admin-tile__label">Registered students</p>
              <p className="admin-tile__value num">{students.length}</p>
              <p className="admin-tile__note">{newThisYear} joined in {schoolYearLabel(year)}</p>
            </GlowCard>
          </RevealItem>
          <RevealItem>
            <GlowCard className="admin-tile">
              <p className="admin-tile__label">Quizzes to mark</p>
              <p className="admin-tile__value num">{toMark}</p>
              <p className="admin-tile__note">{toMark ? 'Written answers waiting for your points' : 'Every written answer is marked'}</p>
              <Link href="/admin/marking" className="admin-tile__action">
                {toMark ? 'Mark answers' : 'Open marking'} <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </GlowCard>
          </RevealItem>
          <RevealItem>
            <GlowCard className="admin-tile">
              <p className="admin-tile__label">Summer break</p>
              <p className="admin-tile__value admin-tile__value--text">
                {formatMonthDay(settings.summerStart)} – {formatMonthDay(settings.summerEnd)}
              </p>
              <Link href="/admin/settings" className="admin-tile__action">
                Change in settings <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </GlowCard>
          </RevealItem>
          <RevealItem>
            <GlowCard className="admin-tile">
              <p className="admin-tile__label">Semester two starts</p>
              <p className="admin-tile__value admin-tile__value--text">{formatMonthDay(settings.semesterTwoStart)}</p>
              <p className="admin-tile__note">Splits every student’s calendar</p>
            </GlowCard>
          </RevealItem>
        </RevealGroup>

        <Reveal>
          <GlowCard className="admin-card today">
            <div className="admin-card__bar">
              <div>
                <h2 className="admin-card__title">Today’s lessons</h2>
                <p className="today__date">{formatDayLong(today)}</p>
              </div>
              {lessons.length > 0 && (
                <p className="today__count">
                  {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'}
                </p>
              )}
            </div>
            {lessons.length === 0 ? (
              <p className="admin-empty">
                No lessons on {WEEKDAYS[weekdayMon0(today)]}s. Add lesson times on a student’s page and they show up here on the right days.
              </p>
            ) : (
              <ol className="today__list">
                {lessons.map(({ person, slot }) => {
                  const state = lessonState(slot, nowMin)
                  return (
                    <li key={`${person.uid}-${slot.start}`} className="today__item" data-state={state}>
                      <Link href={`/admin/students/${person.uid}`} className="today__row">
                        <span className="today__time num">
                          {slot.start}
                          <span className="today__end">–{slot.end}</span>
                        </span>
                        <span className="person__text">
                          <span className="person__name">
                            {person.name} {person.surname}
                          </span>
                          <span className="person__meta">Grade {person.grade}</span>
                        </span>
                        {state === 'now' && <span className="badge badge--green">Now</span>}
                        {state === 'done' && <span className="badge">Done</span>}
                      </Link>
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
              <h2 className="admin-card__title">Students by grade</h2>
              <ul className="grade-bars">
                {byGrade.map((g) => (
                  <li key={g.grade}>
                    <Link href={`/admin/students?grade=${g.grade}`} className="grade-bars__row">
                      <span className="grade-bars__label">Grade {g.grade}</span>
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
                <h2 className="admin-card__title">Newest students</h2>
                <Link href="/admin/students" className="admin-link">
                  All students <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
              {students.length === 0 ? (
                <p className="admin-empty">No students yet. They appear here as soon as they register.</p>
              ) : (
                <ul className="person-list">
                  {students.slice(0, 5).map((s) => (
                    <li key={s.uid}>
                      <Link href={`/admin/students/${s.uid}`} className="person">
                        <StudentAvatar size={36} />
                        <span className="person__text">
                          <span className="person__name">
                            {s.name} {s.surname}
                          </span>
                          <span className="person__meta">{s.email}</span>
                        </span>
                        <span className="badge badge--blue">Grade {s.grade}</span>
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

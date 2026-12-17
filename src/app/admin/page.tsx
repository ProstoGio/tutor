import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { StudentAvatar } from '@/components/brand'
import { GlowCard } from '@/components/motion/GlowCard'
import { Reveal, RevealGroup, RevealItem } from '@/components/motion/Reveal'
import { formatMonthDay } from '@/lib/activity'
import { currentSchoolYear, GRADES, schoolYearLabel } from '@/lib/school-year'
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
              <p className="admin-tile__note">
                <Link href="/admin/marking">{toMark ? 'Mark written answers' : 'Open marking'}</Link>
              </p>
            </GlowCard>
          </RevealItem>
          <RevealItem>
            <GlowCard className="admin-tile">
              <p className="admin-tile__label">Summer break</p>
              <p className="admin-tile__value admin-tile__value--text">
                {formatMonthDay(settings.summerStart)} – {formatMonthDay(settings.summerEnd)}
              </p>
              <p className="admin-tile__note">
                <Link href="/admin/settings">Change in settings</Link>
              </p>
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

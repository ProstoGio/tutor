'use client'
import { useLang, useT } from '@/components/LangProvider'
import { plural } from '@/lib/activity'
import { motion } from 'motion/react'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { StudentAvatar } from '../brand'
import { GRADES, schoolYearLabel } from '@/lib/school-year'

export interface StudentRow {
  uid: string
  name: string
  surname: string
  email: string
  grade: number
  status: string
  joinedYearId: string
}

const STATUS: Record<string, { label: string; tone: string }> = {
  active: { label: 'Active', tone: 'badge--green' },
  'awaiting-12-decision': { label: 'Deciding on 12th grade', tone: 'badge--amber' },
  'not-continuing': { label: 'Not continuing', tone: '' },
  graduated: { label: 'Not attending', tone: 'badge--blue' },
}

/** A grade, every current student (null), or the graduated ones, who are hidden otherwise. */
export type RosterFilter = number | null | 'graduated'

/** Search by name or email, filter by grade; everything happens in the browser on the loaded roster.
 *  Graduated students only show under their own filter. */
export function StudentsTable({ students: everyone, initialGrade }: { students: StudentRow[]; initialGrade: RosterFilter }) {
  const t = useT()
  const lang = useLang()
  const [query, setQuery] = useState('')
  const [grade, setGrade] = useState<RosterFilter>(initialGrade)

  const graduated = everyone.filter((s) => s.status === 'graduated').length
  const students = useMemo(
    () => everyone.filter((s) => (grade === 'graduated') === (s.status === 'graduated')),
    [everyone, grade],
  )
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return students.filter(
      (s) => (grade === null || grade === 'graduated' || s.grade === grade) && (!q || `${s.name} ${s.surname} ${s.email}`.toLowerCase().includes(q)),
    )
  }, [students, query, grade])

  function pickGrade(g: RosterFilter) {
    setGrade(g)
    const url = new URL(window.location.href)
    if (g === null) url.searchParams.delete('grade')
    else url.searchParams.set('grade', String(g))
    window.history.replaceState(null, '', url)
  }

  return (
    <div className="roster">
      <div className="roster__tools">
        <label className="roster__search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">{t('Search students')}</span>
          <input
            type="search"
            className="input"
            placeholder={t('Search by name or email…')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <div className="years roster__grades" role="group" aria-label={t('Filter by grade')}>
          {([null, ...GRADES, 'graduated'] as RosterFilter[]).map((g) => {
            const active = grade === g
            return (
              <button key={g ?? 'all'} type="button" className="years__option" aria-pressed={active} onClick={() => pickGrade(g)}>
                {active && (
                  <motion.span layoutId="grade-pill" className="years__pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} aria-hidden="true" />
                )}
                <span className="years__label">
                  {g === null ? t('All') : g === 'graduated' ? `${t('Not attending')}${graduated ? ` ${graduated}` : ''}` : g}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <p className="roster__count" aria-live="polite">
        {shown.length === students.length ? plural(students.length, 'student', 'students', lang) : t('{n} of {total}', { n: shown.length, total: plural(students.length, 'student', 'students', lang) })}
      </p>

      {shown.length === 0 ? (
        <div className="admin-card admin-empty">
          {students.length > 0
            ? t('No students match. Clear the search or pick another grade.')
            : grade === 'graduated'
              ? t('Nobody here yet. Students who finish 12th grade move here on 1 September, or mark a student as not attending on their page.')
              : t('No students yet. They appear here as soon as they register.')}
        </div>
      ) : (
        <ul className="roster__list">
          {shown.map((s) => {
            const status = STATUS[s.status] ?? STATUS.active
            return (
              <li key={s.uid}>
                <Link href={`/admin/students/${s.uid}`} className="roster__row">
                  <StudentAvatar size={40} />
                  <span className="person__text">
                    <span className="person__name">
                      {s.name} {s.surname}
                    </span>
                    <span className="person__meta">{s.email}</span>
                  </span>
                  <span className="roster__grade num">{t('Grade {n}', { n: s.grade })}</span>
                  <span className="roster__joined">{t('Joined {year}', { year: schoolYearLabel(s.joinedYearId) })}</span>
                  <span className={`badge ${status.tone}`}>{t(status.label)}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

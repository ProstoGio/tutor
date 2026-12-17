'use client'
import { useLang, useT } from '@/components/LangProvider'
import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { quizTitle } from '@/lib/quizzes'
import { formatWhen } from '@/lib/activity'
import type { AttemptRow } from '@/lib/server/admin-attempts'


/** Rows of attempts linking to the marking page. Shows the student when listing several students. */
export function AttemptList({ rows, from, showStudent }: { rows: AttemptRow[]; from: 'marking' | 'student'; showStudent?: boolean }) {
  const t = useT()
  const lang = useLang()
  return (
    <ul className="att-list">
      {rows.map((r) => {
        const body = (
          <>
            <span className="att-list__main">
              <span className="att-list__quiz">
                {quizTitle(r.quizNumber, lang)}
                {r.round > 1 && <span className="att-list__round"> · {t('attempt {n}', { n: r.round })}</span>}
              </span>
              <span className="att-list__meta">
                {showStudent && r.student && (
                  <>
                    {r.student.name} {r.student.surname}
                    {r.student.grade !== null && <>, {t('grade {n}', { n: r.student.grade })}</>} ·{' '}
                  </>
                )}
                {r.status === 'submitted' ? (r.submittedAt ? formatWhen(r.submittedAt, lang, { time: false, short: true }) : t('Submitted')) : t('In progress')}
              </span>
            </span>
            <span className="att-list__tags">
              {r.reopenedAt && <span className="badge">{t('Reopened')}</span>}
              {r.pending > 0 && <span className="badge badge--amber">{t('{n} to mark', { n: r.pending })}</span>}
              {r.status === 'submitted' && r.scorePct !== null && <span className="att-list__score num">{Math.round(r.scorePct)}%</span>}
              {r.status === 'in_progress' && <span className="badge badge--blue">{t('Taking now')}</span>}
            </span>
            {r.status === 'submitted' && <ChevronRight className="att-list__go" size={18} aria-hidden="true" />}
          </>
        )
        return (
          <li key={r.attemptId}>
            {r.status === 'submitted' ? (
              <Link href={`/admin/attempts/${r.attemptId}?from=${from}`} className="att-list__row">
                {body}
              </Link>
            ) : (
              <div className="att-list__row att-list__row--static">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

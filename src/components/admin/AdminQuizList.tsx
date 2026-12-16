'use client'
import { motion } from 'motion/react'
import Link from 'next/link'
import { Clock, ListChecks, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { GRADES } from '@/lib/school-year'
import type { AdminQuizRow } from '@/lib/server/admin-quizzes'

const pill = { type: 'spring', stiffness: 420, damping: 34 } as const
const STATUS = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
  { value: 'archived', label: 'Archived' },
] as const

function StatusBadge({ q }: { q: AdminQuizRow }) {
  if (q.status === 'draft') return <span className="badge">Draft</span>
  if (q.status === 'archived') return <span className="badge">Archived</span>
  return (
    <span className="aq__badges">
      <span className="badge badge--green">Published · v{q.version}</span>
      {q.unpublishedChanges && <span className="badge badge--amber">Unpublished changes</span>}
    </span>
  )
}

export function AdminQuizList({ quizzes, topicNames }: { quizzes: AdminQuizRow[]; topicNames: Record<string, string> }) {
  const [status, setStatus] = useState<(typeof STATUS)[number]['value']>('all')
  const [grade, setGrade] = useState<number | null>(null)
  const shown = useMemo(
    () => quizzes.filter((q) => (status === 'all' || q.status === status) && (grade === null || q.grade === grade)),
    [quizzes, status, grade],
  )

  return (
    <div className="roster">
      <div className="roster__tools">
        <div className="years roster__grades" role="group" aria-label="Filter by status">
          {STATUS.map((s) => (
            <button key={s.value} type="button" className="years__option" aria-pressed={status === s.value} onClick={() => setStatus(s.value)}>
              {status === s.value && <motion.span layoutId="aq-status" className="years__pill" transition={pill} aria-hidden="true" />}
              <span className="years__label">{s.label}</span>
            </button>
          ))}
        </div>
        <div className="years roster__grades" role="group" aria-label="Filter by grade">
          {[null, ...GRADES].map((g) => (
            <button key={g ?? 'all'} type="button" className="years__option" aria-pressed={grade === g} onClick={() => setGrade(g)}>
              {grade === g && <motion.span layoutId="aq-grade" className="years__pill" transition={pill} aria-hidden="true" />}
              <span className="years__label">{g === null ? 'All grades' : g}</span>
            </button>
          ))}
        </div>
      </div>

      {quizzes.length === 0 ? (
        <div className="admin-empty aq__empty">
          <p className="aq__empty-title">No quizzes yet</p>
          <p>Create the first one with the + button. It stays a draft until you publish it.</p>
          <Link href="/admin/quizzes/new" className="btn btn--primary">
            <Plus size={18} aria-hidden="true" /> New quiz
          </Link>
        </div>
      ) : shown.length === 0 ? (
        <div className="admin-empty">No quizzes match these filters.</div>
      ) : (
        <ul className="roster__list">
          {shown.map((q) => (
            <li key={q.id}>
              <Link href={`/admin/quizzes/${q.id}`} className="roster__row aq__row">
                <span className="aq__number num">N{q.number}</span>
                <span className="person__text">
                  <span className="person__name">{topicNames[q.topicId] ?? 'No topic yet'}</span>
                  <span className="person__meta">{q.grade ? `Grade ${q.grade}` : 'No grade yet'}</span>
                </span>
                <span className="aq__facts">
                  <span>
                    <ListChecks size={14} aria-hidden="true" /> {q.questionCount}
                  </span>
                  <span>
                    <Clock size={14} aria-hidden="true" /> {q.durationMin} min
                  </span>
                </span>
                <StatusBadge q={q} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

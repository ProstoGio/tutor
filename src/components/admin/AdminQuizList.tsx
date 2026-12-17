'use client'
import { plural } from '@/lib/activity'
import { useLang, useT } from '@/components/LangProvider'
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { Check, Clock, ListChecks, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { GRADES } from '@/lib/school-year'
import type { AdminQuizRow, Taxonomy } from '@/lib/server/admin-quizzes'

const pill = { type: 'spring', stiffness: 420, damping: 34 } as const
const STATUS = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
  { value: 'archived', label: 'Archived' },
] as const

function StatusBadge({ q }: { q: AdminQuizRow }) {
  const t = useT()
  if (q.status === 'draft') return <span className="badge">{t('Draft')}</span>
  if (q.status === 'archived') return <span className="badge">{t('Archived')}</span>
  return (
    <span className="aq__badges">
      <span className="badge badge--green">{t('Published · v{n}', { n: q.version })}</span>
      {q.unpublishedChanges && <span className="badge badge--amber">{t('Unpublished changes')}</span>}
    </span>
  )
}

export function AdminQuizList({ quizzes, taxonomy }: { quizzes: AdminQuizRow[]; taxonomy: Taxonomy }) {
  const t = useT()
  const lang = useLang()
  const [status, setStatus] = useState<(typeof STATUS)[number]['value']>('all')
  const [grade, setGrade] = useState<number | null>(null)
  const [topicId, setTopicId] = useState<string | null>(null)
  const [subIds, setSubIds] = useState<string[]>([])
  const topicNames = useMemo(() => new Map(taxonomy.topics.map((t) => [t.id, t.name])), [taxonomy])

  // Topic counts follow the grade filter, so the list on the left shows what's actually there.
  const inGrade = useMemo(() => quizzes.filter((q) => grade === null || q.grade === grade), [quizzes, grade])
  const topics = useMemo(
    () =>
      taxonomy.topics
        .filter((t) => !t.archived && (grade === null || t.grades.includes(grade)))
        .map((t) => ({ ...t, count: inGrade.filter((q) => q.topicId === t.id).length })),
    [taxonomy, grade, inGrade],
  )
  const topic = topics.find((t) => t.id === topicId) ?? null
  const subtopics = useMemo(
    () =>
      taxonomy.subtopics
        .filter((s) => s.topicId === topicId && !s.archived && (grade === null || s.grades.includes(grade)))
        .map((s) => ({ ...s, count: inGrade.filter((q) => q.subtopicIds.includes(s.id)).length })),
    [taxonomy, topicId, grade, inGrade],
  )
  const shown = useMemo(
    () =>
      inGrade.filter(
        (q) =>
          (status === 'all' || q.status === status) &&
          (!topicId || q.topicId === topicId) &&
          (!subIds.length || q.subtopicIds.some((s) => subIds.includes(s))),
      ),
    [inGrade, status, topicId, subIds],
  )
  const filtered = status !== 'all' || grade !== null || topicId !== null

  function chooseGrade(g: number | null) {
    setGrade(g)
    // Keep the topic only if it is taught in the new grade.
    if (g !== null && topicId && !taxonomy.topics.find((t) => t.id === topicId)?.grades.includes(g)) {
      setTopicId(null)
      setSubIds([])
    }
  }

  return (
    <div className="qs__body">
      <aside className="qs__topics glow-card" aria-label={t('Topics')}>
        <p className="qs__aside-title">{t('Topics')}</p>
        <ul className="topic-list">
          {[{ id: null, name: 'All topics', count: inGrade.length }, ...topics].map((tp) => {
            const active = topicId === tp.id
            return (
              <li key={tp.id ?? 'all'}>
                <button
                  type="button"
                  className="topic-list__item"
                  aria-pressed={active}
                  data-empty={tp.count === 0 || undefined}
                  onClick={() => {
                    setTopicId(tp.id)
                    setSubIds([])
                  }}
                >
                  {active && <motion.span layoutId="aq-topic" className="topic-list__pill" transition={pill} aria-hidden="true" />}
                  <span className="topic-list__name">{t(tp.name)}</span>
                  <span className="topic-list__count num">{tp.count}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </aside>

      <section className="qs__main roster" aria-label={t('Quiz list')}>
      <AnimatePresence initial={false} mode="popLayout">
        {topic && subtopics.length > 0 && (
          <motion.div
            key={topic.id}
            className="subs"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          >
            <p className="subs__title" id="aq-subs-title">
              {t('Subtopics of {topic}', { topic: t(topic.name) })} <span className="subs__hint">{t('choose one or more')}</span>
            </p>
            <div className="subs__list" role="group" aria-labelledby="aq-subs-title">
              {subtopics.map((s) => {
                const on = subIds.includes(s.id)
                return (
                  <button
                    key={s.id}
                    type="button"
                    className="subchip"
                    aria-pressed={on}
                    data-empty={s.count === 0 || undefined}
                    onClick={() => setSubIds((ids) => (on ? ids.filter((x) => x !== s.id) : [...ids, s.id]))}
                  >
                    {on && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                    {t(s.name)}
                    <span className="subchip__count num">{s.count}</span>
                  </button>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="roster__tools">
        <div className="years roster__grades" role="group" aria-label={t('Filter by status')}>
          {STATUS.map((s) => (
            <button key={s.value} type="button" className="years__option" aria-pressed={status === s.value} onClick={() => setStatus(s.value)}>
              {status === s.value && <motion.span layoutId="aq-status" className="years__pill" transition={pill} aria-hidden="true" />}
              <span className="years__label">{t(s.label)}</span>
            </button>
          ))}
        </div>
        <div className="years roster__grades" role="group" aria-label={t('Filter by grade')}>
          {[null, ...GRADES].map((g) => (
            <button key={g ?? 'all'} type="button" className="years__option" aria-pressed={grade === g} onClick={() => chooseGrade(g)}>
              {grade === g && <motion.span layoutId="aq-grade" className="years__pill" transition={pill} aria-hidden="true" />}
              <span className="years__label">{g === null ? t('All grades') : g}</span>
            </button>
          ))}
        </div>
        <p className="qs__count" aria-live="polite">
          {plural(shown.length, 'quiz', 'quizzes', lang)}
          {filtered && (
            <button
              type="button"
              className="qs__clear"
              onClick={() => {
                setStatus('all')
                setGrade(null)
                setTopicId(null)
                setSubIds([])
              }}
            >
              <X size={14} aria-hidden="true" /> {t('Clear filters')}
            </button>
          )}
        </p>
      </div>

      {quizzes.length === 0 ? (
        <div className="admin-empty aq__empty">
          <p className="aq__empty-title">{t('No quizzes yet')}</p>
          <p>{t('Create the first one with the + button. It stays a draft until you publish it.')}</p>
          <Link href="/admin/quizzes/new" className="btn btn--primary">
            <Plus size={18} aria-hidden="true" /> {t('New quiz')}
          </Link>
        </div>
      ) : shown.length === 0 ? (
        <div className="admin-empty">{t('No quizzes match these filters.')}</div>
      ) : (
        <ul className="roster__list">
          {shown.map((q) => (
            <li key={q.id}>
              <Link href={`/admin/quizzes/${q.id}`} className="roster__row aq__row">
                <span className="aq__number num">N{q.number}</span>
                <span className="person__text">
                  <span className="person__name">{t(topicNames.get(q.topicId) ?? 'No topic yet')}</span>
                  <span className="person__meta">{q.grade ? t('Grade {n}', { n: q.grade }) : t('No grade yet')}</span>
                </span>
                <span className="aq__facts">
                  <span>
                    <ListChecks size={14} aria-hidden="true" /> {q.questionCount}
                  </span>
                  <span>
                    <Clock size={14} aria-hidden="true" /> {t('{n} min', { n: q.durationMin })}
                  </span>
                </span>
                <StatusBadge q={q} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      </section>
    </div>
  )
}

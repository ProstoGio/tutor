'use client'
import { plural } from '@/lib/activity'
import { useLang, useT } from '@/components/LangProvider'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, CircleCheck, Clock, ListChecks, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  countQuizzes,
  filterQuizzes,
  filtersToQuery,
  NO_FILTERS,
  progress,
  STATE_FILTERS,
  type QuizFilters,
  type QuizListItem,
  type QuizOrder,
  type TopicOption,
} from '@/lib/quizzes'
import { Countdown } from './Countdown'
import { QuizDetails } from './QuizDetails'

const pill = { type: 'spring', stiffness: 420, damping: 34 } as const

function StateIcon({ quiz }: { quiz: QuizListItem }) {
  const t = useT()
  if (quiz.state === 'completed')
    return (
      <span className="qrow__icon qrow__icon--done" aria-label={t('Completed')}>
        <Check size={16} strokeWidth={3} aria-hidden="true" />
      </span>
    )
  if (quiz.state === 'in-progress')
    return (
      <span className="qrow__icon qrow__icon--active" aria-label={t('In progress')}>
        <span className="qd__pulse" aria-hidden="true" />
      </span>
    )
  return <span className="qrow__icon" aria-label={t('Not started')} />
}

function QuizRow({ quiz, serverNow, onOpen }: { quiz: QuizListItem; serverNow: string; onOpen: () => void }) {
  const t = useT()
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
    >
      <button type="button" className={`qrow qrow--${quiz.state}`} onClick={onOpen} aria-haspopup="dialog">
        <StateIcon quiz={quiz} />
        <span className="qrow__main">
          <span className="qrow__title">{quiz.name}</span>
          <span className="qrow__topic">
            {t(quiz.topicName)}
            <span className="qrow__subs">{quiz.subtopicNames.map((n) => t(n)).join(', ')}</span>
          </span>
        </span>
        <span className="qrow__facts">
          <span>
            <Clock size={14} aria-hidden="true" /> {t('{n} min', { n: quiz.durationMin })}
          </span>
          <span>
            <ListChecks size={14} aria-hidden="true" /> {quiz.questionCount}
          </span>
        </span>
        <span className="qrow__end">
          {quiz.state === 'completed' &&
            (quiz.scorePct === null ? (
              <span className="badge badge--amber">{t('Awaiting review')}</span>
            ) : (
              <span className="badge badge--green">
                <CircleCheck size={13} aria-hidden="true" /> {Math.round(quiz.scorePct)}%
              </span>
            ))}
          {quiz.state === 'in-progress' && quiz.deadline && <Countdown className="qrow__timer num" deadline={quiz.deadline} serverNow={serverNow} />}
          {quiz.state === 'not-started' && (
            <span className="qrow__go">
              {t('Details')} <ArrowRight size={16} aria-hidden="true" />
            </span>
          )}
        </span>
      </button>
    </motion.li>
  )
}

/** The quizset: topic and subtopic filters on the left, the quizzes in the tutor's order on the right.
 *  Filters live in the URL, so a filtered view can be bookmarked or shared. */
export function Quizset({
  grade,
  quizzes,
  topics,
  orders,
  initialFilters,
  serverNow,
}: {
  grade: number
  quizzes: QuizListItem[]
  topics: TopicOption[]
  orders: QuizOrder[]
  initialFilters: QuizFilters
  serverNow: string
}) {
  const lang = useLang()
  const t = useT()
  const [filters, setFilters] = useState(initialFilters)
  const [openId, setOpenId] = useState<string | null>(null)

  const counts = useMemo(() => countQuizzes(quizzes), [quizzes])
  const stats = useMemo(() => progress(quizzes), [quizzes])
  const shown = useMemo(() => filterQuizzes(quizzes, filters, orders, grade), [quizzes, filters, orders, grade])
  const topic = topics.find((t) => t.id === filters.topicId) ?? null
  const open = quizzes.find((q) => q.id === openId) ?? null
  const filtered = filters.topicId !== null || filters.state !== 'all'

  function apply(next: QuizFilters) {
    setFilters(next)
    window.history.replaceState(null, '', `${window.location.pathname}${filtersToQuery(next)}`)
  }

  const toggleSub = (id: string) =>
    apply({
      ...filters,
      subtopicIds: filters.subtopicIds.includes(id) ? filters.subtopicIds.filter((s) => s !== id) : [...filters.subtopicIds, id],
    })

  return (
    <div className="qs">
      <header className="qs__head">
        <div>
          <h1 className="qs__title">{t('Quizzes')}</h1>
          <p className="qs__lede">{t('Grade {n}. Pick any quiz and start whenever you like.', { n: grade })}</p>
        </div>
        {stats.total > 0 && (
          <div className="qs__progress" aria-label={t('{done} of {total} quizzes completed', { done: stats.done, total: stats.total })}>
            <p>
              <span className="qs__progress-num num">{stats.done}</span>
              <span className="qs__progress-of num"> / {stats.total}</span> {t('completed')}
            </p>
            <span className="qs__bar" aria-hidden="true">
              <motion.span
                className="qs__bar-done"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: stats.done / stats.total }}
                transition={{ type: 'spring', stiffness: 120, damping: 22 }}
              />
              <motion.span
                className="qs__bar-active"
                style={{ left: `${(stats.done / stats.total) * 100}%` }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: stats.active / stats.total }}
                transition={{ type: 'spring', stiffness: 120, damping: 22, delay: 0.1 }}
              />
            </span>
            {stats.active > 0 && <p className="qs__progress-note">{t('{n} in progress', { n: stats.active })}</p>}
          </div>
        )}
      </header>

      <div className="qs__body">
        <aside className="qs__topics glow-card" aria-label={t('Topics')}>
          <p className="qs__aside-title">{t('Topics')}</p>
          <ul className="topic-list">
            {[{ id: null, name: 'All topics', count: quizzes.length }, ...topics.map((tp) => ({ id: tp.id, name: tp.name, count: counts.topics.get(tp.id) ?? 0 }))].map(
              (tp) => {
                const active = filters.topicId === tp.id
                return (
                  <li key={tp.id ?? 'all'}>
                    <button
                      type="button"
                      className="topic-list__item"
                      aria-pressed={active}
                      data-empty={tp.count === 0 || undefined}
                      onClick={() => apply({ ...filters, topicId: tp.id, subtopicIds: [] })}
                    >
                      {active && <motion.span layoutId="topic-pill" className="topic-list__pill" transition={pill} aria-hidden="true" />}
                      <span className="topic-list__name">{t(tp.name)}</span>
                      <span className="topic-list__count num">{tp.count}</span>
                    </button>
                  </li>
                )
              },
            )}
          </ul>
        </aside>

        <section className="qs__main" aria-label={t('Quiz list')}>
          <AnimatePresence initial={false} mode="popLayout">
            {topic && topic.subtopics.length > 0 && (
              <motion.div
                key={topic.id}
                className="subs"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              >
                <p className="subs__title" id="subs-title">
                  Subtopics of {topic.name} <span className="subs__hint">choose one or more</span>
                </p>
                <div className="subs__list" role="group" aria-labelledby="subs-title">
                  {topic.subtopics.map((s) => {
                    const on = filters.subtopicIds.includes(s.id)
                    const n = counts.subtopics.get(s.id) ?? 0
                    return (
                      <button key={s.id} type="button" className="subchip" aria-pressed={on} onClick={() => toggleSub(s.id)} data-empty={n === 0 || undefined}>
                        {on && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                        {t(s.name)}
                        <span className="subchip__count num">{n}</span>
                      </button>
                    )
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="qs__toolbar">
            <div className="years" role="group" aria-label={t('Filter by status')}>
              {STATE_FILTERS.map((s) => {
                const active = filters.state === s.value
                return (
                  <button key={s.value} type="button" className="years__option" aria-pressed={active} onClick={() => apply({ ...filters, state: s.value })}>
                    {active && <motion.span layoutId="state-pill" className="years__pill" transition={pill} aria-hidden="true" />}
                    <span className="years__label">{t(s.label)}</span>
                  </button>
                )
              })}
            </div>
            <p className="qs__count" aria-live="polite">
              {plural(shown.length, 'quiz', 'quizzes', lang)}
              {filtered && (
                <button type="button" className="qs__clear" onClick={() => apply(NO_FILTERS)}>
                  <X size={14} aria-hidden="true" /> {t('Clear filters')}
                </button>
              )}
            </p>
          </div>

          {quizzes.length === 0 ? (
            <div className="qs__empty glow-card">
              <p className="qs__empty-title">{t('No quizzes for grade {n} yet', { n: grade })}</p>
              <p>{t('Your tutor adds them here. When one is published it appears in this list straight away.')}</p>
            </div>
          ) : shown.length === 0 ? (
            <div className="qs__empty glow-card">
              <p className="qs__empty-title">{t('No quizzes match these filters')}</p>
              <p>{t('Try another topic or status.')}</p>
              <button type="button" className="btn btn--sm" onClick={() => apply(NO_FILTERS)}>
                {t('Clear filters')}
              </button>
            </div>
          ) : (
            <ul className="qlist glow-card">
              <AnimatePresence initial={false} mode="popLayout">
                {shown.map((q) => (
                  <QuizRow key={q.id} quiz={q} serverNow={serverNow} onOpen={() => setOpenId(q.id)} />
                ))}
              </AnimatePresence>
            </ul>
          )}
        </section>
      </div>

      <QuizDetails quiz={open} serverNow={serverNow} onClose={() => setOpenId(null)} />
    </div>
  )
}

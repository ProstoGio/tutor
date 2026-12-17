'use client'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, ChevronRight, Clock, X } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { formatDayLong, formatDuration, plural, type ActivityItem } from '@/lib/activity'
import type { DayKey } from '@/lib/school-year'

const RECENT = 6

function StatusBadge({ item }: { item: ActivityItem }) {
  if (item.status === 'awaiting-review') return <span className="badge badge--amber">Awaiting review</span>
  if (item.endedBy === 'time-up') return <span className="badge">Completed · time ran out</span>
  return <span className="badge badge--green">Completed</span>
}

function Row({ item, viewer }: { item: ActivityItem; viewer: 'self' | 'admin' }) {
  const pct = item.scorePct
  const href =
    viewer === 'admin' ? `/admin/attempts/${item.attemptId}?from=student` : `/app/quizzes/${item.quizId}?attempt=${encodeURIComponent(item.attemptId)}`
  return (
    <motion.li
      layout="position"
      className="act__item"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
    >
      <Link href={href} className="act__row" aria-label={`Quiz N${item.quizNumber}, ${item.topicName}: open ${viewer === 'admin' ? 'answers' : 'your answers'}`}>
      <span className="act__number num" aria-hidden="true">
        N{item.quizNumber}
      </span>
      <div className="act__what">
        <p className="act__topic">{item.topicName}</p>
        {item.subtopicNames.length > 0 && <p className="act__sub">{item.subtopicNames.join(', ')}</p>}
        <p className="act__meta">
          <span>
            <CalendarDays size={14} aria-hidden="true" /> {formatDayLong(item.day)}
          </span>
          <span>
            <Clock size={14} aria-hidden="true" /> {formatDuration(item.timeSpentSec)}
          </span>
          <StatusBadge item={item} />
        </p>
      </div>
      <div className="act__score">
        <p className="act__pct num">{pct === null ? '—' : `${Math.round(pct)}%`}</p>
        <p className="act__counts">
          <span className="act__ok">{item.correct} correct</span>
          {item.partial > 0 && <> · {item.partial} partly</>}
          {' · '}
          <span className="act__bad">{item.incorrect} incorrect</span>
          {item.pending > 0 && <> · {item.pending} to review</>}
        </p>
        <span className="act__bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${(pct ?? 0) / 100})` }} />
        </span>
      </div>
      <ChevronRight className="act__go" size={18} aria-hidden="true" />
      </Link>
    </motion.li>
  )
}

/** Below the calendar: the most recent quizzes, or the selected day's. */
export function ActivityList({
  items,
  day,
  onClearDay,
  yearLabel,
  viewer = 'self',
}: {
  items: ActivityItem[]
  day: DayKey | null
  onClearDay: () => void
  yearLabel: string
  viewer?: 'self' | 'admin'
}) {
  const [expanded, setExpanded] = useState(false)
  const list = day ? items.filter((i) => i.day === day) : items
  const visible = day || expanded ? list : list.slice(0, RECENT)

  return (
    <section className="act glow-card" aria-labelledby="act-title">
      <header className="act__head">
        <div>
          <h3 id="act-title" className="act__title">
            {day ? formatDayLong(day) : 'Recent activity'}
          </h3>
          <p className="act__lede" aria-live="polite">
            {day ? plural(list.length, 'quiz', 'quizzes') + ' finished this day' : list.length ? `Latest quizzes in ${yearLabel}` : ''}
          </p>
        </div>
        {day && (
          <button type="button" className="btn btn--sm btn--ghost" onClick={onClearDay}>
            <X size={16} aria-hidden="true" /> Show recent
          </button>
        )}
      </header>

      {list.length === 0 ? (
        <div className="act__empty">
          <p className="act__empty-title">No quizzes finished in {yearLabel}</p>
          <p>
            {viewer === 'self'
              ? 'Each quiz you finish shows up here with its score, and turns that day green on the calendar.'
              : 'Quizzes this student finishes show up here with their scores.'}
          </p>
        </div>
      ) : (
        <ul className="act__list">
          <AnimatePresence mode="popLayout" initial={false}>
            {visible.map((item) => (
              <Row key={item.attemptId} item={item} viewer={viewer} />
            ))}
          </AnimatePresence>
        </ul>
      )}

      {!day && list.length > RECENT && (
        <div className="act__more">
          <button type="button" className="btn btn--sm" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
            {expanded ? 'Show fewer' : `Show all ${list.length}`}
          </button>
        </div>
      )}
    </section>
  )
}

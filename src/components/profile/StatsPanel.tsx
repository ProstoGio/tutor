'use client'
import { useLang, useT } from '@/components/LangProvider'
import { motion } from 'motion/react'
import { CircleCheck, CircleDashed, CircleMinus, CircleX, Contrast } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatDuration, plural, type YearSummary } from '@/lib/activity'
import { GlowCard } from '../motion/GlowCard'
import { CountUp } from './CountUp'

const spring = { type: 'spring', stiffness: 120, damping: 22 } as const
const pctText = (n: number) => `${Math.round(n)}%`

/* ---------- answers ring ---------- */

interface Slice {
  key: string
  label: string
  value: number
  color: string
  icon: ReactNode
}

const R = 52
const STROKE = 10
const GAP = 0.012 // fraction of the circle left empty between slices (the 2px surface gap)

function AnswersRing({ slices, total, center }: { slices: Slice[]; total: number; center: ReactNode }) {
  let start = 0
  const shown = slices.filter((s) => s.value > 0)
  return (
    <div className="ring">
      <svg viewBox="0 0 128 128" className="ring__svg" aria-hidden="true">
        <circle cx="64" cy="64" r={R} fill="none" stroke="var(--paper-sunk)" strokeWidth={STROKE} />
        {total > 0 &&
          shown.map((s) => {
            const frac = s.value / total
            const len = Math.max(frac - (shown.length > 1 ? GAP : 0), 0.004)
            const rotate = -90 + start * 360
            start += frac
            return (
              <motion.circle
                key={s.key}
                cx="64"
                cy="64"
                r={R}
                fill="none"
                stroke={s.color}
                strokeWidth={STROKE}
                strokeLinecap="round"
                transform={`rotate(${rotate} 64 64)`}
                initial={{ pathLength: 0 }}
                whileInView={{ pathLength: len }}
                viewport={{ once: true }}
                transition={spring}
              />
            )
          })}
      </svg>
      <div className="ring__center">{center}</div>
    </div>
  )
}

/* ---------- pieces ---------- */

function Bar({ value, max, tone = 'var(--prussian)' }: { value: number; max: number; tone?: string }) {
  return (
    <span className="bar" aria-hidden="true">
      <motion.span
        style={{ background: tone, originX: 0 }}
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: max > 0 ? value / max : 0 }}
        viewport={{ once: true }}
        transition={spring}
      />
    </span>
  )
}

function Tile({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="tile">
      <dt className="tile__label">{label}</dt>
      <dd className="tile__value num">{value}</dd>
      {note && <dd className="tile__note">{note}</dd>}
    </div>
  )
}

/** LeetCode-style statistics for the selected school year, computed from the activity records. */
export function StatsPanel({ s, yearLabel, viewer = 'self' }: { s: YearSummary; yearLabel: string; viewer?: 'self' | 'admin' }) {
  const t = useT()
  const lang = useLang()
  const n = (count: number, one: string, many?: string) => plural(count, one, many, lang)
  const answered = s.correct + s.partial + s.incorrect + s.pending + s.unanswered
  const slices: Slice[] = [
    { key: 'correct', label: t('Correct'), value: s.correct, color: 'var(--correct)', icon: <CircleCheck size={16} /> },
    // Only appears once the tutor has given part marks for a written answer.
    ...(s.partial > 0
      ? [{ key: 'partial', label: t('Partly correct'), value: s.partial, color: 'var(--act-2)', icon: <Contrast size={16} /> }]
      : []),
    { key: 'pending', label: t('Awaiting review'), value: s.pending, color: 'var(--amber)', icon: <CircleDashed size={16} /> },
    { key: 'incorrect', label: t('Incorrect'), value: s.incorrect, color: 'var(--signal)', icon: <CircleX size={16} /> },
    { key: 'unanswered', label: t('Left blank'), value: s.unanswered, color: 'var(--graphite-soft)', icon: <CircleMinus size={16} /> },
  ]
  const maxMonth = Math.max(1, ...s.months.map((m) => m.count))
  const maxTopic = Math.max(1, ...s.topics.map((t) => t.count))

  return (
    <div className="stats">
      <GlowCard className="stats__card stats__answers">
        <h3 className="stats__title">{t('Answers')}</h3>
        <div className="answers">
          <AnswersRing
            slices={slices}
            total={answered}
            center={
              <>
                <span className="ring__value num">{s.avgScore === null ? '—' : <CountUp value={s.avgScore} format={pctText} />}</span>
                <span className="ring__label">{t('average score')}</span>
              </>
            }
          />
          <ul className="answers__list">
            {slices.map((sl) => (
              <li key={sl.key} className="answers__row">
                <span className="answers__icon" style={{ color: sl.color }} aria-hidden="true">
                  {sl.icon}
                </span>
                <span className="answers__label">{sl.label}</span>
                <span className="answers__count num">{sl.value}</span>
                <Bar value={sl.value} max={answered} tone={sl.color} />
              </li>
            ))}
          </ul>
        </div>
        <p className="stats__foot">
          {answered ? t('{questions} across {quizzes}', { questions: n(answered, 'question'), quizzes: n(s.completed, 'quiz', 'quizzes') }) : t('No answers yet in {year}', { year: yearLabel })}
        </p>
      </GlowCard>

      <GlowCard className="stats__card">
        <h3 className="stats__title">{t('Performance')}</h3>
        <dl className="tiles">
          <Tile
            label={t('Rating')}
            value={<CountUp value={s.rating} />}
            note={s.pointsPossible ? t('of {n} possible points', { n: s.pointsPossible }) : t('points earned this year')}
          />
          <Tile label={t('Quizzes completed')} value={<CountUp value={s.completed} />} />
          <Tile label={t('Best score')} value={s.bestScore === null ? '—' : <CountUp value={s.bestScore} format={pctText} />} />
          <Tile label={t('Time solving')} value={formatDuration(s.timeSpentSec, lang)} />
          <Tile
            label={t('Active weeks')}
            value={<CountUp value={s.activeWeeks} />}
            note={s.weeksSoFar ? t('of {weeks} so far', { weeks: n(s.weeksSoFar, 'school week') }) : undefined}
          />
          <Tile label={t('Longest streak')} value={n(s.longestStreak, 'day')} note={n(s.activeDays, 'active day')} />
        </dl>
        <p className="stats__foot">
          {viewer === 'self'
            ? t('Rating is the total points you earned this school year. Each question is worth the points your tutor set.')
            : t('Rating is the total points earned this school year, using the points you set per question.')}
        </p>
      </GlowCard>

      <GlowCard className="stats__card">
        <h3 className="stats__title">{t('Quizzes by month')}</h3>
        <div className="months" role="img" aria-label={s.months.map((m) => `${t(m.label)}: ${m.count}`).join(', ')}>
          {s.months.map((m, i) => (
            <div key={m.key} className="months__col" data-summer={m.summer || undefined} data-tip={`${t(m.label)}: ${n(m.count, 'quiz', 'quizzes')}`}>
              <span className="months__value num">{m.count > 0 ? m.count : ''}</span>
              <span className="months__track">
                <motion.span
                  className="months__bar"
                  style={{ originY: 1 }}
                  initial={{ scaleY: 0 }}
                  whileInView={{ scaleY: m.count / maxMonth }}
                  viewport={{ once: true }}
                  transition={{ ...spring, delay: i * 0.03 }}
                />
              </span>
              <span className="months__label">{t(m.label)}</span>
            </div>
          ))}
        </div>
      </GlowCard>

      <GlowCard className="stats__card">
        <h3 className="stats__title">{t('Topics')}</h3>
        {s.topics.length === 0 ? (
          <p className="stats__empty">{viewer === 'self' ? t('Topics you practise appear here, with how often and how well.') : t('Topics practised appear here, with how often and how well.')}</p>
        ) : (
          <ul className="topics">
            {s.topics.slice(0, 6).map((tp) => (
              <li key={tp.name} className="topics__row">
                <span className="topics__name">{t(tp.name)}</span>
                <span className="topics__meta num">
                  {n(tp.count, 'quiz', 'quizzes')}
                  {tp.avgScore !== null && ` · ${t('{pct}% avg', { pct: Math.round(tp.avgScore) })}`}
                </span>
                <Bar value={tp.count} max={maxTopic} />
              </li>
            ))}
          </ul>
        )}
      </GlowCard>
    </div>
  )
}

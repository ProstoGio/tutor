'use client'
import { useLang, useT } from '@/components/LangProvider'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, Check, CircleDashed, Contrast, Hourglass, Lock, Minus, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { formatWhen } from '@/lib/activity'
import { formatDuration, toleranceLabel, type AttemptReview as Review, type ReviewQuestion } from '@/lib/attempts'
import { quizTitle } from '@/lib/quizzes'
import type { QuestionStatus } from '@/lib/schema'
import { CountUp } from '../profile/CountUp'
import { RichLine, RichText } from '../rich/RichText'
import { Button, ButtonLink } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { typeHint } from './QuestionInput'
import './attempt.css'

const STATUS: Record<QuestionStatus, { label: string; Icon: typeof Check }> = {
  correct: { label: 'Correct', Icon: Check },
  partial: { label: 'Partly correct', Icon: Contrast },
  incorrect: { label: 'Incorrect', Icon: X },
  unanswered: { label: 'Not answered', Icon: Minus },
  pending: { label: 'Awaiting review', Icon: Hourglass },
}

/** A finished attempt: the score, then every question with the student's answer and the correct one.
 *  Opened right after submitting, it starts with the results window. */
export function AttemptReview({
  review,
  justFinished,
  back = { href: '/app/quizzes', label: 'All quizzes' },
}: {
  review: Review
  justFinished: boolean
  back?: { href: string; label: string }
}) {
  const t = useT()
  const lang = useLang()
  const router = useRouter()
  const [showResults, setShowResults] = useState(justFinished)
  const { quiz } = review

  function closeResults() {
    setShowResults(false)
    // Drop ?done=1 so a reload doesn't reopen the window.
    router.replace(`/app/quizzes/${quiz.id}`, { scroll: false })
  }

  return (
    <main id="main" className="app-main">
      <div className="container qr">
        <ButtonLink href={back.href} variant="ghost" size="sm" icon={<ArrowLeft size={16} aria-hidden="true" />} className="qr__back">
          {t(back.label)}
        </ButtonLink>

        <header className="qr__head">
          <div>
            <h1 className="qr__title">{quizTitle(quiz.number, lang)}</h1>
            <p className="qr__topic">
              {t(quiz.topicName)}
              {quiz.subtopicNames.length > 0 && <span> · {quiz.subtopicNames.map((n) => t(n)).join(', ')}</span>}
            </p>
          </div>
          <p className="qr__lock">
            <Lock size={14} aria-hidden="true" /> {t('Completed and locked')}
          </p>
        </header>

        <Summary review={review} />

        <ol className="qr__list">
          {review.questions.map((q, i) => (
            <li key={q.id}>
              <ReviewCard q={q} n={i + 1} />
            </li>
          ))}
        </ol>

        <p className="qr__foot">
          {t('Only your tutor can reopen this quiz for another attempt. This attempt stays in your history either way.')}
        </p>
      </div>

      <Dialog
        open={showResults}
        onClose={closeResults}
        title={t('{quiz} submitted', { quiz: quizTitle(quiz.number, lang) })}
        footer={
          <>
            <ButtonLink href="/app/quizzes">{t('Back to quizzes')}</ButtonLink>
            <Button variant="primary" onClick={closeResults}>
              {t('Review answers')}
            </Button>
          </>
        }
      >
        <Results review={review} />
      </Dialog>

    </main>
  )
}

/* ---------- score ---------- */

export function ScoreRing({ pct }: { pct: number | null }) {
  const t = useT()
  const reduce = useReducedMotion()
  const r = 52
  const c = 2 * Math.PI * r
  const tone = pct === null ? 'pending' : pct >= 80 ? 'high' : pct >= 50 ? 'mid' : 'low'
  return (
    <div className={`score-ring score-ring--${tone}`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="score-ring__track" cx="60" cy="60" r={r} />
        {pct !== null && (
          <motion.circle
            className="score-ring__fill"
            cx="60"
            cy="60"
            r={r}
            strokeDasharray={c}
            initial={{ strokeDashoffset: reduce ? c * (1 - pct / 100) : c }}
            animate={{ strokeDashoffset: c * (1 - pct / 100) }}
            transition={{ duration: reduce ? 0 : 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
          />
        )}
      </svg>
      <p className="score-ring__value">
        {pct === null ? (
          <span className="score-ring__pending">{t('Awaiting review')}</span>
        ) : (
          <>
            <span className="num">
              <CountUp value={pct} format={(n) => String(Math.round(n))} />
            </span>
            <span className="score-ring__pct">%</span>
          </>
        )}
      </p>
    </div>
  )
}

export function Tally({ review }: { review: Review }) {
  const t = useT()
  const o = review.outcome
  const items = [
    { key: 'correct', label: t('Correct'), value: o.correct },
    ...(o.partial ? [{ key: 'partial', label: t('Partly correct'), value: o.partial }] : []),
    { key: 'incorrect', label: t('Incorrect'), value: o.incorrect },
    { key: 'unanswered', label: t('Not answered'), value: o.unanswered },
    ...(o.pending ? [{ key: 'pending', label: t('Awaiting review'), value: o.pending }] : []),
  ]
  return (
    <dl className="tally">
      {items.map((it) => (
        <div key={it.key} className={`tally__item tally__item--${it.key}`}>
          <dt>{it.label}</dt>
          <dd className="num">{it.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Facts({ review }: { review: Review }) {
  const t = useT()
  const lang = useLang()
  const o = review.outcome
  return (
    <dl className="facts">
      <div>
        <dt>{t('Points')}</dt>
        <dd className="num">
          {o.pointsAwarded} / {o.pointsPossible}
          {o.pending > 0 && <span className="facts__note"> {t('so far')}</span>}
        </dd>
      </div>
      <div>
        <dt>{t('Time spent')}</dt>
        <dd className="num">
          {formatDuration(review.timeSpentSec, lang)}
          <span className="facts__note"> {t('of {n} min', { n: review.quiz.durationMin })}</span>
        </dd>
      </div>
      <div>
        <dt>{review.endedBy === 'time-up' ? t('Time ran out') : t('Submitted')}</dt>
        <dd>{formatWhen(review.submittedAt, lang)}</dd>
      </div>
    </dl>
  )
}

function Results({ review }: { review: Review }) {
  const t = useT()
  const o = review.outcome
  return (
    <div className="results">
      <ScoreRing pct={o.scorePct} />
      <p className="results__line">
        {o.scorePct === null
          ? t('Your written answers go to your tutor for marking. The score appears once they’re reviewed.')
          : o.pending
            ? t('Score of the automatically marked questions. Written answers are waiting for your tutor.')
            : review.endedBy === 'time-up'
              ? t('Time ran out, so your saved answers were handed in.')
              : t('Every answer is marked.')}
      </p>
      <Tally review={review} />
      <Facts review={review} />
    </div>
  )
}

function Summary({ review }: { review: Review }) {
  const t = useT()
  return (
    <section className="qr__summary panel" aria-label={t('Result')}>
      <ScoreRing pct={review.outcome.scorePct} />
      <div className="qr__summary-body">
        <Tally review={review} />
        <Facts review={review} />
      </div>
    </section>
  )
}

/* ---------- questions ---------- */

export function ReviewCard({ q, n }: { q: ReviewQuestion; n: number }) {
  const t = useT()
  const lang = useLang()
  const { label, Icon } = STATUS[q.result.status]
  return (
    <article className={`qr-card qr-card--${q.result.status}`} aria-labelledby={`qr-${q.id}`}>
      <header className="qr-card__head">
        <p className="qr-card__meta" id={`qr-${q.id}`}>
          {t('Question {n}', { n })} · {t(typeHint(q))}
        </p>
        <p className="qr-card__status">
          <Icon size={15} strokeWidth={2.5} aria-hidden="true" />
          {t(label)}
          <span className="qr-card__pts num">
            {q.result.status === 'pending' ? `– / ${q.result.possible}` : `${q.result.awarded} / ${q.result.possible}`}
          </span>
        </p>
      </header>

      <RichText text={q.prompt} className="qr-card__prompt" />

      {(q.type === 'single' || q.type === 'multiple') && (
        <ul className="qr-opts">
          {q.options.map((o) => {
            const picked = Array.isArray(q.answer) ? q.answer.includes(o.id) : q.answer === o.id
            const right = q.correctOptionIds?.includes(o.id) ?? false
            const state = right ? 'right' : picked ? 'wrong' : 'plain'
            return (
              <li key={o.id} className={`qr-opt qr-opt--${state}${picked ? ' is-picked' : ''}`}>
                <span className="qr-opt__mark" aria-hidden="true">
                  {right ? <Check size={14} strokeWidth={3} /> : picked ? <X size={14} strokeWidth={3} /> : <CircleDashed size={14} />}
                </span>
                <span className="qr-opt__text">
                  <RichLine text={o.text} />
                </span>
                <span className="qr-opt__tags">
                  {picked && <span className="qr-tag">{t('Your answer')}</span>}
                  {right && <span className="qr-tag qr-tag--right">{t('Correct')}</span>}
                  {right && !picked && q.type === 'multiple' && <span className="qr-tag qr-tag--missed">{t('Missed')}</span>}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {q.type === 'short' && (
        <dl className="qr-text">
          <div>
            <dt>{t('Your answer')}</dt>
            <dd className={q.answer ? '' : 'qr-text__none'}>{typeof q.answer === 'string' && q.answer ? q.answer : t('No answer')}</dd>
          </div>
          <div>
            <dt>{(q.accepted?.length ?? 0) > 1 ? t('Accepted answers') : t('Correct answer')}</dt>
            <dd>
              {q.accepted?.join(' · ')}
              {q.numeric && toleranceLabel(q.tolerance) && <span className="qr-text__tol"> ({t('within {tol}', { tol: toleranceLabel(q.tolerance, lang) ?? '' })})</span>}
            </dd>
          </div>
        </dl>
      )}

      {q.type === 'long' && (
        <div className="qr-long">
          <p className="qr-long__label">{t('Your answer')}</p>
          {typeof q.answer === 'string' && q.answer ? <p className="qr-long__text">{q.answer}</p> : <p className="qr-text__none">{t('No answer')}</p>}
          {q.result.feedback && (
            <>
              <p className="qr-long__label">{t('Tutor’s comment')}</p>
              <p className="qr-long__text">{q.result.feedback}</p>
            </>
          )}
        </div>
      )}
    </article>
  )
}

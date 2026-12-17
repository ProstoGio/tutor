'use client'
import { useLang, useT } from '@/components/LangProvider'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, CloudOff, LoaderCircle, Send, Timer } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { saveAnswersAction, submitAttemptAction } from '@/app/app/quizzes/[quizId]/actions'
import { answeredCount, isAnswered, type Answers, type LiveAttempt } from '@/lib/attempts'
import { formatCountdown, quizTitle } from '@/lib/quizzes'
import type { AnswerValue } from '@/lib/schema'
import { useTimeLeft } from '../quizzes/Countdown'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/Dialog'
import { Alert } from '../ui/State'
import { QuestionInput, typeHint } from './QuestionInput'
import './attempt.css'

type SaveState = 'saved' | 'dirty' | 'saving' | 'error' | 'closed'

const SAVE_DELAY = 800

/** The timed quiz: one question at a time, a navigator, the timer, autosave and submission.
 *  The server owns the deadline and the grading; this page only draws and sends answers. */
export function QuizAttempt({ attempt }: { attempt: LiveAttempt }) {
  const t = useT()
  const lang = useLang()
  const { quiz, questions, attemptId } = attempt
  const router = useRouter()
  const reduce = useReducedMotion()

  const [answers, setAnswers] = useState<Answers>(attempt.answers)
  const [index, setIndex] = useState(() => Math.max(0, questions.findIndex((q) => !isAnswered(attempt.answers[q.id]))))
  const [direction, setDirection] = useState(1)
  const [save, setSave] = useState<SaveState>('saved')
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const left = useTimeLeft(attempt.deadline, attempt.serverNow)
  const timeUp = left <= 0
  const answered = answeredCount(questions, answers)
  const q = questions[index]

  /* ---------- autosave: one request at a time, always the latest answers ---------- */
  const latest = useRef(answers)
  const inFlight = useRef(false)
  const again = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  // Retries call the latest flush through this ref (a callback can't name itself before it exists).
  const retry = useRef<() => void>(() => {})

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current)
    if (inFlight.current) {
      again.current = true
      return
    }
    inFlight.current = true
    setSave('saving')
    const res = await saveAnswersAction(attemptId, latest.current)
    inFlight.current = false
    if (!res.ok) {
      setSave('error')
      if (res.signedOut) router.push('/login')
      // Retry on its own; the answers stay on this page meanwhile.
      timer.current = window.setTimeout(() => retry.current(), 4000)
      return
    }
    if ('closed' in res.data) {
      setSave('closed')
      return
    }
    if (again.current) {
      again.current = false
      retry.current()
    } else setSave('saved')
  }, [attemptId, router])

  useEffect(() => {
    retry.current = () => void flush()
  }, [flush])

  function answer(id: string, value: AnswerValue | null) {
    const next = { ...latest.current }
    if (value === null || !isAnswered(value)) delete next[id]
    else next[id] = value
    latest.current = next
    setAnswers(next)
    setSave('dirty')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void flush(), SAVE_DELAY)
  }

  useEffect(() => () => window.clearTimeout(timer.current), [])

  // Leaving with unsaved typing: ask the browser to warn first.
  useEffect(() => {
    if (save !== 'dirty' && save !== 'saving' && save !== 'error') return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [save])

  /* ---------- submit ---------- */
  const submit = useCallback(async () => {
    setSubmitting(true)
    setSubmitError(null)
    window.clearTimeout(timer.current)
    const res = await submitAttemptAction(attemptId, latest.current)
    if (!res.ok) {
      setSubmitting(false)
      setConfirming(false)
      setSubmitError(res.error)
      if (res.signedOut) router.push('/login')
      return
    }
    setSave('saved')
    router.replace(`/app/quizzes/${quiz.id}?done=1`)
    router.refresh()
  }, [attemptId, quiz.id, router])

  // Time's up: hand in what's there. The server grades with its own deadline either way.
  const autoSubmitted = useRef(false)
  useEffect(() => {
    if (!timeUp || autoSubmitted.current) return
    autoSubmitted.current = true
    // Deferred so the state change happens outside this effect's render pass.
    const id = window.setTimeout(() => void submit(), 0)
    return () => window.clearTimeout(id)
  }, [timeUp, submit])

  function go(to: number) {
    if (to < 0 || to >= questions.length || to === index) return
    setDirection(to > index ? 1 : -1)
    setIndex(to)
    document.getElementById('qa-question')?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
  }

  const totalMs = quiz.durationMin * 60_000
  const urgency = timeUp ? 'over' : left <= 60_000 ? 'critical' : left <= Math.min(5 * 60_000, totalMs / 4) ? 'low' : 'ok'
  const locked = submitting || timeUp

  return (
    <main id="main" className="qa">
      <div className="qa__wrap container">
        <header className="qa__head">
          <div className="qa__title">
            <h1>{quizTitle(quiz.number, lang)}</h1>
            <p>
              {t(quiz.topicName)}
              {quiz.subtopicNames.length > 0 && <span className="qa__subs">{quiz.subtopicNames.map((n) => t(n)).join(', ')}</span>}
            </p>
          </div>
          <div className={`qa-timer qa-timer--${urgency}`} role="timer" aria-label={t('Time left')}>
            <Timer size={18} aria-hidden="true" />
            <span className="qa-timer__digits num" suppressHydrationWarning>
              {formatCountdown(left)}
            </span>
            <span className="qa-timer__track" aria-hidden="true">
              <span className="qa-timer__fill" style={{ transform: `scaleX(${Math.max(0, Math.min(1, left / totalMs))})` }} suppressHydrationWarning />
            </span>
          </div>
        </header>

        <div className="qa__body">
          <section className="qa__stage" aria-labelledby="qa-question-label">
            <div id="qa-question" className="qa__anchor" />
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.article
                key={q.id}
                className="qa-card"
                custom={direction}
                initial={reduce ? { opacity: 0 } : { opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                <p className="qa-card__meta" id="qa-question-label">
                  <span className="qa-card__num">
                    {t('Question {n}', { n: index + 1 })}
                    <span className="qa-card__of"> {t('of {n}', { n: questions.length })}</span>
                  </span>
                  <span>
                    {q.points === 1 ? t('1 point') : t('{n} points', { n: q.points })} · {t(typeHint(q))}
                  </span>
                </p>
                <QuestionInput question={q} value={answers[q.id]} onChange={(v) => answer(q.id, v)} disabled={locked} />
              </motion.article>
            </AnimatePresence>

            <nav className="qa__steps" aria-label={t('Question navigation')}>
              <Button onClick={() => go(index - 1)} disabled={index === 0} icon={<ArrowLeft size={18} aria-hidden="true" />}>
                {t('Previous')}
              </Button>
              {index < questions.length - 1 ? (
                <Button variant="primary" onClick={() => go(index + 1)}>
                  {t('Next')}
                  <ArrowRight size={18} aria-hidden="true" />
                </Button>
              ) : (
                <Button variant="primary" onClick={() => setConfirming(true)} disabled={locked} icon={<Send size={17} aria-hidden="true" />}>
                  {t('Submit quiz')}
                </Button>
              )}
            </nav>
          </section>

          <aside className="qa__side" aria-label={t('Progress')}>
            <div className="qa-progress">
              <p className="qa-progress__label">
                {t('{done} of {total} answered', { done: answered, total: questions.length })}
              </p>
              <span className="qa-progress__bar" aria-hidden="true">
                <span style={{ transform: `scaleX(${questions.length ? answered / questions.length : 0})` }} />
              </span>
            </div>

            <ol className="qa-nav" aria-label={t('Questions')}>
              {questions.map((item, i) => {
                const done = isAnswered(answers[item.id])
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`qa-nav__dot${done ? ' is-done' : ''}${i === index ? ' is-current' : ''}`}
                      aria-current={i === index ? 'step' : undefined}
                      aria-label={`${t('Question {n}', { n: i + 1 })}, ${done ? t('answered') : t('not answered')}`}
                      onClick={() => go(i)}
                    >
                      <span className="num">{i + 1}</span>
                    </button>
                  </li>
                )
              })}
            </ol>

            <SaveStatus state={save} />

            {/* Quiet until every question is answered, so it doesn't compete with "Next". */}
            <Button
              variant={answered === questions.length ? 'primary' : 'secondary'}
              block
              onClick={() => setConfirming(true)}
              disabled={locked}
              icon={<Send size={17} aria-hidden="true" />}
            >
              {t('Submit quiz')}
            </Button>
          </aside>
        </div>

        {submitError && (
          <div className="qa__error">
            <Alert tone="error" live>
              {t(submitError)}{' '}
              <button type="button" className="qa__retry" onClick={() => void submit()}>
                {t('Try again')}
              </button>
            </Alert>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirming && !timeUp}
        title={t('Submit this quiz?')}
        confirmLabel={t('Submit')}
        busy={submitting}
        onConfirm={() => void submit()}
        onCancel={() => setConfirming(false)}
      >
        {answered === questions.length ? (
          <p>{t('You answered every question. After submitting, the quiz is locked and you’ll see your results.')}</p>
        ) : (
          <p>
            {questions.length - answered === 1
              ? t('{left} of {total} questions is still unanswered. After submitting, the quiz is locked and you can’t change your answers.', { left: 1, total: questions.length })
              : t('{left} of {total} questions are still unanswered. After submitting, the quiz is locked and you can’t change your answers.', { left: questions.length - answered, total: questions.length })}
          </p>
        )}
      </ConfirmDialog>

      {timeUp && (
        <div className="qa-over" role="alertdialog" aria-modal="true" aria-labelledby="qa-over-title">
          <div className="qa-over__card">
            <Timer size={28} aria-hidden="true" />
            <h2 id="qa-over-title">{t('Time’s up')}</h2>
            <p>{submitError ? t('Your answers are saved. Submitting didn’t go through yet.') : t('Handing in your answers…')}</p>
            {submitError ? (
              <Button variant="primary" onClick={() => void submit()} loading={submitting} loadingText="Submitting">
                {t('Try again')}
              </Button>
            ) : (
              <LoaderCircle className="qa-over__spin" size={22} aria-hidden="true" />
            )}
          </div>
        </div>
      )}
    </main>
  )
}

function SaveStatus({ state }: { state: SaveState }) {
  const t = useT()
  const content = {
    saved: (
      <>
        <Check size={15} aria-hidden="true" /> {t('All answers saved')}
      </>
    ),
    dirty: <>{t('Saving soon…')}</>,
    saving: (
      <>
        <LoaderCircle className="qa-save__spin" size={15} aria-hidden="true" /> {t('Saving…')}
      </>
    ),
    error: (
      <>
        <CloudOff size={15} aria-hidden="true" /> {t('Not saved yet, retrying')}
      </>
    ),
    closed: <>{t('Time’s up: answers are closed')}</>,
  }[state]
  return (
    <p className={`qa-save qa-save--${state}`} role="status">
      {content}
    </p>
  )
}

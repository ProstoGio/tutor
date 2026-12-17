'use client'
import { useLang, useT } from '@/components/LangProvider'
import { ArrowLeft, BookOpenCheck, RotateCcw } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { reopenQuizAction, saveMarksAction } from '@/app/admin/attempts/actions'
import type { AttemptReview } from '@/lib/attempts'
import { quizTitle } from '@/lib/quizzes'
import { formatWhen, plural } from '@/lib/activity'
import { Facts, ReviewCard, ScoreRing, Tally } from '../attempt/AttemptReview'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/Dialog'
import { useToast } from '../ui/Toast'
import '../attempt/attempt.css'

interface Props {
  review: AttemptReview
  student: { uid: string; name: string; surname: string; grade: number | null }
  guidance: Record<string, string>
  canReopen: boolean
  reopened: { at: string | null; by: string; reason: string } | null
  marked: { at: string | null; by: string } | null
  back: { href: string; label: string }
}

type Mark = { awarded: number | null; feedback: string }


/** The tutor's view of one finished attempt: every answer with the key, a points picker and comment for
 *  each written answer, and the way to let the student take the quiz again. */
export function AttemptMarking({ review, student, guidance, canReopen, reopened, marked, back }: Props) {
  const router = useRouter()
  const toast = useToast()
  const t = useT()
  const lang = useLang()
  const fmt = (iso: string | null) => (iso ? formatWhen(iso, lang) : t('just now'))
  const markable = useMemo(() => review.questions.filter((q) => q.type === 'long' && q.result.status !== 'unanswered'), [review.questions])
  const initial = useMemo(
    () =>
      Object.fromEntries(
        markable.map((q) => [q.id, { awarded: q.result.status === 'pending' ? null : q.result.awarded, feedback: q.result.feedback ?? '' }]),
      ) as Record<string, Mark>,
    [markable],
  )
  const [marks, setMarks] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reopening, setReopening] = useState(false)
  const [reopenBusy, setReopenBusy] = useState(false)
  const [reason, setReason] = useState('')

  const dirty = markable.some((q) => marks[q.id].awarded !== initial[q.id].awarded || marks[q.id].feedback.trim() !== initial[q.id].feedback)
  const unmarked = markable.filter((q) => marks[q.id].awarded === null).length
  const name = `${student.name} ${student.surname}`

  function set(id: string, patch: Partial<Mark>) {
    setMarks((m) => ({ ...m, [id]: { ...m[id], ...patch } }))
  }

  async function save() {
    setSaving(true)
    setError(null)
    const payload = Object.fromEntries(
      markable.filter((q) => marks[q.id].awarded !== null).map((q) => [q.id, { awarded: marks[q.id].awarded, feedback: marks[q.id].feedback }]),
    )
    const res = await saveMarksAction(review.attemptId, payload)
    setSaving(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    toast(res.data.pending ? t('Marks saved. {n} still to mark.', { n: res.data.pending }) : t('Marks saved. The student can see them now.'))
    router.refresh()
  }

  async function reopen() {
    setReopenBusy(true)
    const res = await reopenQuizAction(review.attemptId, reason)
    setReopenBusy(false)
    setReopening(false)
    if (!res.ok) {
      toast(res.error, 'error')
      return
    }
    toast(t('{quiz} is open again for {name}.', { quiz: quizTitle(review.quiz.number, lang), name: student.name }))
    router.refresh()
  }

  return (
    <main id="main" className="app-main">
      <div className="container qr">
        <Link href={back.href} className="admin-link admin-back">
          <ArrowLeft size={16} aria-hidden="true" /> {t(back.label)}
        </Link>

        <header className="qr__head">
          <div>
            <h1 className="qr__title">{quizTitle(review.quiz.number, lang)}</h1>
            <p className="qr__topic">
              <Link href={`/admin/students/${student.uid}`} className="mk__student">
                {name}
              </Link>
              {student.grade !== null && <> · {t('Grade {n}', { n: student.grade })}</>} · {t(review.quiz.topicName)}
            </p>
          </div>
          {review.outcome.pending > 0 ? (
            <p className="mk__flag">
              <BookOpenCheck size={15} aria-hidden="true" /> {t('{answers} to mark', { answers: plural(review.outcome.pending, 'written answer', 'written answers', lang) })}
            </p>
          ) : (
            marked && <p className="mk__note">{t('Marked {when}', { when: fmt(marked.at) })}</p>
          )}
        </header>

        <section className="qr__summary panel" aria-label={t('Result')}>
          <ScoreRing pct={review.outcome.scorePct} />
          <div className="qr__summary-body">
            <Tally review={review} />
            <Facts review={review} />
          </div>
        </section>

        <section className="mk-reopen panel" aria-label={t('Quiz access')}>
          {canReopen ? (
            <>
              <div>
                <p className="mk-reopen__title">{t('Locked for {name}', { name: student.name })}</p>
                <p className="mk-reopen__text">{t('Reopen it to let them take the quiz again. This attempt, its answers and its score stay in their history.')}</p>
              </div>
              <Button icon={<RotateCcw size={16} aria-hidden="true" />} onClick={() => setReopening(true)}>
                Reopen quiz
              </Button>
            </>
          ) : (
            <div>
              <p className="mk-reopen__title">{reopened ? t('Reopened') : t('Not the latest attempt')}</p>
              <p className="mk-reopen__text">
                {reopened
                  ? t('You reopened this quiz {when}{reason}. {name} can take it again; this attempt stays in their history.', { when: fmt(reopened.at), reason: reopened.reason ? `: “${reopened.reason}”` : '', name: student.name })
                  : t('A newer attempt of this quiz exists, so it can only be reopened from that one.')}
              </p>
            </div>
          )}
        </section>

        <ol className="qr__list">
          {review.questions.map((q, i) => (
            <li key={q.id}>
              <ReviewCard q={q} n={i + 1} />
              {marks[q.id] && (
                <MarkBox
                  id={q.id}
                  max={q.points}
                  mark={marks[q.id]}
                  guidance={guidance[q.id]}
                  onChange={(patch) => set(q.id, patch)}
                  disabled={saving}
                />
              )}
            </li>
          ))}
        </ol>
      </div>

      {markable.length > 0 && (
        <div className="mk-bar" role="region" aria-label={t('Save marks')}>
          <div className="container mk-bar__inner">
            <p className="mk-bar__text" role="status">
              {error ? (
                <span className="mk-bar__error">{t(error)}</span>
              ) : unmarked ? (
                t('{n} of {answers} not marked yet', { n: unmarked, answers: plural(markable.length, 'written answer', 'written answers', lang) })
              ) : dirty ? (
                t('Unsaved changes')
              ) : (
                t('All written answers are marked')
              )}
            </p>
            <Button variant="primary" onClick={save} disabled={!dirty} loading={saving} loadingText="Saving">
              Save marks
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={reopening}
        title={t('Reopen {quiz} for {name}?', { quiz: quizTitle(review.quiz.number, lang), name: student.name })}
        confirmLabel="Reopen quiz"
        busy={reopenBusy}
        onConfirm={reopen}
        onCancel={() => setReopening(false)}
      >
        <p>{t('They’ll see it as not started and can take it again with a fresh timer. This attempt stays in their history and statistics.')}</p>
        <label className="mk-reason">
          <span>{t('Reason (optional, only you see it)')}</span>
          <textarea className="textarea" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      </ConfirmDialog>
    </main>
  )
}

function MarkBox({
  id,
  max,
  mark,
  guidance,
  onChange,
  disabled,
}: {
  id: string
  max: number
  mark: Mark
  guidance?: string
  onChange: (patch: Partial<Mark>) => void
  disabled: boolean
}) {
  const t = useT()
  const points = Array.from({ length: max + 1 }, (_, i) => i)
  return (
    <div className={`mk-box${mark.awarded === null ? ' mk-box--todo' : ''}`}>
      {guidance && (
        <div className="mk-box__guide">
          <p className="mk-box__label">{t('Your marking notes')}</p>
          <p>{guidance}</p>
        </div>
      )}
      <fieldset className="mk-box__points" disabled={disabled}>
        <legend className="mk-box__label">{t('Points (out of {n})', { n: max })}</legend>
        {max <= 10 ? (
          <div className="mk-points">
            {points.map((p) => (
              <label key={p} className={`mk-points__opt${mark.awarded === p ? ' is-on' : ''}`}>
                <input type="radio" name={`mk-${id}`} aria-label={p === 1 ? t('1 point') : t('{n} points', { n: p })} checked={mark.awarded === p} onChange={() => onChange({ awarded: p })} />
                <span className="num">{p}</span>
              </label>
            ))}
            <span className="mk-points__of num" aria-hidden="true">
              / {max}
            </span>
          </div>
        ) : (
          <div className="mk-points">
            <input
              className="input mk-points__input num"
              type="number"
              min={0}
              max={max}
              step={1}
              value={mark.awarded ?? ''}
              aria-label={t('Points (out of {n})', { n: max })}
              onChange={(e) => onChange({ awarded: e.target.value === '' ? null : Math.max(0, Math.min(max, Math.round(Number(e.target.value)))) })}
            />
            <span className="mk-points__of num">/ {max}</span>
          </div>
        )}
      </fieldset>
      <label className="mk-box__comment">
        <span className="mk-box__label">{t('Comment for the student (optional)')}</span>
        <textarea
          className="textarea"
          rows={2}
          maxLength={2000}
          value={mark.feedback}
          disabled={disabled}
          onChange={(e) => onChange({ feedback: e.target.value })}
        />
      </label>
    </div>
  )
}

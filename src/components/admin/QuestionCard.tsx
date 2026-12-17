'use client'
import { useT } from '@/components/LangProvider'
import { motion } from 'motion/react'
import { ArrowDown, ArrowUp, Check, Copy, Plus, Trash2, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { newId, QUESTION_TYPES, type EditorQuestion, type EditorQuestionType } from '@/lib/quiz-editor'
import { inputKind, inputShortcut, type FieldEl, type FieldKind, type Target } from '../editor/actions'
import { RichField } from '../editor/RichField'
import { formulaErrors } from '../rich/RichText'
import { QuestionImageField } from './QuestionImageField'
import { TextTools } from './TextTools'

interface Props {
  q: EditorQuestion
  index: number
  /** The always-present empty card at the end ("another question appears below"). */
  ghost: boolean
  first: boolean
  last: boolean
  issue?: string
  onChange: (q: EditorQuestion) => void
  onMove: (dir: -1 | 1) => void
  onDuplicate: () => void
  onDelete: () => void
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  const text = useT()(label)
  return (
    <button type="button" className="qc__icon" aria-label={text} title={text} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

/** One question container, Google Forms style: prompt, type, answers and the correct answer(s). */
export function QuestionCard({ q, index, ghost, first, last, issue, onChange, onMove, onDuplicate, onDelete }: Props) {
  const set = <K extends keyof EditorQuestion>(k: K, v: EditorQuestion[K]) => onChange({ ...q, [k]: v })
  const choice = q.type === 'single' || q.type === 'multiple'
  // The field the toolbar acts on: a rich editor, a typed-answer input or the formula panel.
  const active = useRef<Target | null>(null)
  const [kind, setKind] = useState<FieldKind>('rich')
  const activate = (t: Target) => {
    active.current = t
    setKind(t.kind)
  }
  const errors = useMemo(
    () => [q.prompt, ...(choice ? q.options.map((o) => o.text) : []), q.type === 'long' ? q.guidance : ''].flatMap(formulaErrors),
    [q.prompt, q.options, q.guidance, q.type, choice],
  )
  const t = useT()
  const label = t('Question {n}', { n: index + 1 })

  function setType(type: EditorQuestionType) {
    // Switching single ← multiple keeps options; going to single keeps only the first correct one.
    let options = q.options
    if (type === 'single') {
      let seen = false
      options = options.map((o) => {
        const keep = o.correct && !seen
        if (o.correct) seen = true
        return { ...o, correct: keep }
      })
    }
    onChange({ ...q, type, options })
  }

  function markCorrect(id: string) {
    set(
      'options',
      q.options.map((o) => (q.type === 'single' ? { ...o, correct: o.id === id } : o.id === id ? { ...o, correct: !o.correct } : o)),
    )
  }

  return (
    <motion.section
      layout="position"
      id={`q-${q.id}`}
      className="qc"
      data-ghost={ghost || undefined}
      data-issue={issue ? true : undefined}
      aria-label={ghost ? t('New question') : label}
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      onFocusCapture={(e) => {
        const k = inputKind(e.target as Element)
        if (k === 'plain') activate({ type: 'input', el: e.target as FieldEl, kind: k })
      }}
      onKeyDown={(e) => {
        if (active.current?.type === 'input' && e.target === active.current.el) inputShortcut(e, active.current)
      }}
    >
      <div className="qc__head">
        <span className="qc__index">{ghost ? t('Next question') : label}</span>
        <select className="select qc__type" aria-label={`${label}: ${t('answer type')}`} value={q.type} onChange={(e) => setType(e.target.value as EditorQuestionType)}>
          {QUESTION_TYPES.map((qt) => (
            <option key={qt.value} value={qt.value}>
              {t(qt.label)}
            </option>
          ))}
        </select>
        <label className="qc__points">
          <input
            type="number"
            className="input"
            min={1}
            max={100}
            value={q.points}
            onChange={(e) => set('points', Math.min(100, Math.max(1, Math.round(Number(e.target.value) || 1))))}
            aria-label={`${label}: ${t('points')}`}
          />
          <span>{q.points === 1 ? t('point') : t('points')}</span>
        </label>
      </div>

      <TextTools getTarget={() => active.current} kind={kind} />

      <RichField
        variant="prompt"
        mode="rich"
        value={q.prompt}
        onChange={(v) => set('prompt', v)}
        label={`${label}: ${t('question text')}`}
        placeholder={ghost ? t('Write another question…') : t('Write the question…')}
        onActivate={activate}
      />

      <QuestionImageField image={q.image} label={label} onChange={(image) => set('image', image)} />

      {choice && (
        <div className="qc__options" role="group" aria-label={`${label}: ${t('options')}`}>
          {q.options.map((o, i) => (
            <div key={o.id} className="opt" data-correct={o.correct || undefined}>
              <button
                type="button"
                className={`opt__mark opt__mark--${q.type}`}
                aria-pressed={o.correct}
                aria-label={t('Mark option {n} as correct', { n: i + 1 })}
                title={t('Mark as correct')}
                onClick={() => markCorrect(o.id)}
              >
                {o.correct && <Check size={13} strokeWidth={3.2} aria-hidden="true" />}
              </button>
              <RichField
                variant="option"
                mode="line"
                value={o.text}
                onChange={(v) => set('options', q.options.map((x) => (x.id === o.id ? { ...x, text: v } : x)))}
                label={t('Option {n}', { n: i + 1 })}
                placeholder={t('Option {n}', { n: i + 1 })}
                onActivate={activate}
              />
              {o.correct && <span className="opt__tag">{t('Correct')}</span>}
              <IconButton label={t('Remove option {n}', { n: i + 1 })} onClick={() => set('options', q.options.filter((x) => x.id !== o.id))} disabled={q.options.length <= 2}>
                <X size={16} aria-hidden="true" />
              </IconButton>
            </div>
          ))}
          {q.options.length < 12 && (
            <button type="button" className="qc__add" onClick={() => set('options', [...q.options, { id: newId('o'), text: '', correct: false }])}>
              <Plus size={16} aria-hidden="true" /> {t('Add option')}
            </button>
          )}
          <p className="qc__hint">
            {q.type === 'single' ? t('Click the circle next to the one correct answer.') : t('Tick every correct answer. Students must select exactly these.')}
          </p>
        </div>
      )}

      {q.type === 'short' && (
        <div className="qc__short">
          <p className="qc__sublabel">{t('Accepted answers')}</p>
          {q.accepted.map((a, i) => (
            <div key={i} className="opt opt--answer">
              <Check size={16} className="opt__ok" aria-hidden="true" />
              <input
                data-kind="plain"
                className="opt__text"
                value={a}
                placeholder={q.numeric ? t('e.g. 9.8 or 9,8 m/s²') : t('Accepted answer')}
                maxLength={200}
                onChange={(e) => set('accepted', q.accepted.map((x, j) => (j === i ? e.target.value : x)))}
                aria-label={t('Accepted answer {n}', { n: i + 1 })}
              />
              <IconButton label={t('Remove accepted answer {n}', { n: i + 1 })} onClick={() => set('accepted', q.accepted.filter((_, j) => j !== i))} disabled={q.accepted.length <= 1}>
                <X size={16} aria-hidden="true" />
              </IconButton>
            </div>
          ))}
          {q.accepted.length < 20 && (
            <button type="button" className="qc__add" onClick={() => set('accepted', [...q.accepted, ''])}>
              <Plus size={16} aria-hidden="true" /> {t('Add another accepted answer')}
            </button>
          )}
          <div className="qc__numeric">
            <label className="switch">
              <input type="checkbox" checked={q.numeric} onChange={(e) => set('numeric', e.target.checked)} />
              <span className="switch__track" aria-hidden="true" />
              {t('Compare as numbers')}
            </label>
            {q.numeric && (
              <label className="qc__tol">
                {t('Allowed error')}
                <input
                  type="number"
                  className="input"
                  min={0}
                  max={100}
                  step={0.5}
                  value={q.tolerancePct}
                  onChange={(e) => set('tolerancePct', Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                />
                %
              </label>
            )}
          </div>
          <p className="qc__hint">
            {q.numeric
              ? t('Numbers match whatever the format: 0.5, 0,5, 5·10⁻¹ and units after the number all count.')
              : t('Matching ignores capital letters and extra spaces.')}
          </p>
        </div>
      )}

      {q.type === 'long' && (
        <div className="qc__long">
          <p className="qc__sublabel">{t('Expected answer or marking criteria')}</p>
          <RichField
            variant="notes"
            mode="rich"
            value={q.guidance}
            onChange={(v) => set('guidance', v)}
            label={`${label}: ${t('expected answer or marking criteria')}`}
            placeholder={t('What a full-marks answer should contain. Only you see this when marking.')}
            onActivate={activate}
          />
          <p className="qc__hint">{t('Long answers are marked by you. The student sees “awaiting review” until you do.')}</p>
        </div>
      )}

      {errors.length > 0 && (
        <ul className="qc__warn" role="status">
          {errors.map((err, i) => (
            <li key={i}>
              {t('Formula')} <code>{err.tex.length > 40 ? `${err.tex.slice(0, 40)}…` : err.tex}</code> {t('can’t be read:')} {err.message}
            </li>
          ))}
        </ul>
      )}

      {issue && (
        <p className="qc__issue" role="alert">
          {issue}
        </p>
      )}

      {!ghost && (
        <div className="qc__foot">
          <IconButton label="Move up" onClick={() => onMove(-1)} disabled={first}>
            <ArrowUp size={17} aria-hidden="true" />
          </IconButton>
          <IconButton label="Move down" onClick={() => onMove(1)} disabled={last}>
            <ArrowDown size={17} aria-hidden="true" />
          </IconButton>
          <IconButton label="Duplicate question" onClick={onDuplicate}>
            <Copy size={17} aria-hidden="true" />
          </IconButton>
          <IconButton label="Delete question" onClick={onDelete}>
            <Trash2 size={17} aria-hidden="true" />
          </IconButton>
        </div>
      )}
    </motion.section>
  )
}

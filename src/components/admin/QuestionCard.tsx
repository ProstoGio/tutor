'use client'
import { motion } from 'motion/react'
import { ArrowDown, ArrowUp, Check, Copy, Plus, Trash2, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { hasMarkup } from '@/lib/math-text'
import { newId, QUESTION_TYPES, type EditorQuestion, type EditorQuestionType } from '@/lib/quiz-editor'
import { formulaErrors, RichLine, RichText } from '../rich/RichText'
import { kindOf, shortcut, TextTools, type FieldEl, type FieldKind } from './TextTools'

const isField = (t: EventTarget): t is FieldEl =>
  (t instanceof HTMLTextAreaElement || t instanceof HTMLInputElement) && Boolean((t as HTMLElement).dataset.kind)

/** Rendered preview of formatted text, shown under the field while editing. */
function Preview({ text }: { text: string }) {
  if (!hasMarkup(text)) return null
  return (
    <div className="qc__preview" aria-label="Preview">
      <span className="qc__preview-label" aria-hidden="true">
        Preview
      </span>
      <RichText text={text} />
    </div>
  )
}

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
  return (
    <button type="button" className="qc__icon" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

/** One question container, Google Forms style: prompt, type, answers and the correct answer(s). */
export function QuestionCard({ q, index, ghost, first, last, issue, onChange, onMove, onDuplicate, onDelete }: Props) {
  const set = <K extends keyof EditorQuestion>(k: K, v: EditorQuestion[K]) => onChange({ ...q, [k]: v })
  const choice = q.type === 'single' || q.type === 'multiple'
  const promptRef = useRef<HTMLTextAreaElement>(null)
  const active = useRef<FieldEl | null>(null)
  const [kind, setKind] = useState<FieldKind>('rich')
  const errors = useMemo(
    () => [q.prompt, ...(choice ? q.options.map((o) => o.text) : []), q.type === 'long' ? q.guidance : ''].flatMap(formulaErrors),
    [q.prompt, q.options, q.guidance, q.type, choice],
  )
  const label = `Question ${index + 1}`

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
      aria-label={ghost ? 'New question' : label}
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      onFocusCapture={(e) => {
        if (!isField(e.target)) return
        active.current = e.target
        setKind(kindOf(e.target))
      }}
      onKeyDown={(e) => {
        if (isField(e.target)) shortcut(e, e.target)
      }}
    >
      <div className="qc__head">
        <span className="qc__index">{ghost ? 'Next question' : label}</span>
        <select className="select qc__type" aria-label={`${label}: answer type`} value={q.type} onChange={(e) => setType(e.target.value as EditorQuestionType)}>
          {QUESTION_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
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
            aria-label={`${label}: points`}
          />
          <span>{q.points === 1 ? 'point' : 'points'}</span>
        </label>
      </div>

      <TextTools getField={() => active.current ?? promptRef.current} kind={kind} />

      <textarea
        ref={promptRef}
        data-kind="rich"
        className="qc__prompt"
        rows={2}
        placeholder={ghost ? 'Write another question…' : 'Write the question…'}
        value={q.prompt}
        maxLength={4000}
        onChange={(e) => set('prompt', e.target.value)}
        aria-label={`${label}: question text`}
      />
      <Preview text={q.prompt} />

      {choice && (
        <div className="qc__options" role="group" aria-label={`${label}: options`}>
          {q.options.map((o, i) => (
            <div key={o.id} className="opt" data-correct={o.correct || undefined}>
              <button
                type="button"
                className={`opt__mark opt__mark--${q.type}`}
                aria-pressed={o.correct}
                aria-label={`Mark option ${i + 1} as correct`}
                title="Mark as correct"
                onClick={() => markCorrect(o.id)}
              >
                {o.correct && <Check size={13} strokeWidth={3.2} aria-hidden="true" />}
              </button>
              <input
                data-kind="line"
                className="opt__text"
                value={o.text}
                placeholder={`Option ${i + 1}`}
                maxLength={500}
                onChange={(e) => set('options', q.options.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)))}
                aria-label={`Option ${i + 1}`}
              />
              {o.correct && <span className="opt__tag">Correct</span>}
              <IconButton label={`Remove option ${i + 1}`} onClick={() => set('options', q.options.filter((x) => x.id !== o.id))} disabled={q.options.length <= 2}>
                <X size={16} aria-hidden="true" />
              </IconButton>
              {hasMarkup(o.text) && (
                <span className="opt__preview">
                  <RichLine text={o.text} />
                </span>
              )}
            </div>
          ))}
          {q.options.length < 12 && (
            <button type="button" className="qc__add" onClick={() => set('options', [...q.options, { id: newId('o'), text: '', correct: false }])}>
              <Plus size={16} aria-hidden="true" /> Add option
            </button>
          )}
          <p className="qc__hint">
            {q.type === 'single' ? 'Click the circle next to the one correct answer.' : 'Tick every correct answer. Students must select exactly these.'}
          </p>
        </div>
      )}

      {q.type === 'short' && (
        <div className="qc__short">
          <p className="qc__sublabel">Accepted answers</p>
          {q.accepted.map((a, i) => (
            <div key={i} className="opt opt--answer">
              <Check size={16} className="opt__ok" aria-hidden="true" />
              <input
                data-kind="plain"
                className="opt__text"
                value={a}
                placeholder={q.numeric ? 'e.g. 9.8 or 9,8 m/s²' : 'Accepted answer'}
                maxLength={200}
                onChange={(e) => set('accepted', q.accepted.map((x, j) => (j === i ? e.target.value : x)))}
                aria-label={`Accepted answer ${i + 1}`}
              />
              <IconButton label={`Remove accepted answer ${i + 1}`} onClick={() => set('accepted', q.accepted.filter((_, j) => j !== i))} disabled={q.accepted.length <= 1}>
                <X size={16} aria-hidden="true" />
              </IconButton>
            </div>
          ))}
          {q.accepted.length < 20 && (
            <button type="button" className="qc__add" onClick={() => set('accepted', [...q.accepted, ''])}>
              <Plus size={16} aria-hidden="true" /> Add another accepted answer
            </button>
          )}
          <div className="qc__numeric">
            <label className="switch">
              <input type="checkbox" checked={q.numeric} onChange={(e) => set('numeric', e.target.checked)} />
              <span className="switch__track" aria-hidden="true" />
              Compare as numbers
            </label>
            {q.numeric && (
              <label className="qc__tol">
                Allowed error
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
              ? 'Numbers match whatever the format: 0.5, 0,5, 5·10⁻¹ and units after the number all count.'
              : 'Matching ignores capital letters and extra spaces.'}
          </p>
        </div>
      )}

      {q.type === 'long' && (
        <div className="qc__long">
          <p className="qc__sublabel">Expected answer or marking criteria</p>
          <textarea
            data-kind="rich"
            className="textarea"
            rows={3}
            value={q.guidance}
            maxLength={4000}
            placeholder="What a full-marks answer should contain. Only you see this when marking."
            onChange={(e) => set('guidance', e.target.value)}
          />
          <Preview text={q.guidance} />
          <p className="qc__hint">Long answers are marked by you. The student sees “awaiting review” until you do.</p>
        </div>
      )}

      {errors.length > 0 && (
        <ul className="qc__warn" role="status">
          {errors.map((err, i) => (
            <li key={i}>
              Formula <code>{err.tex.length > 40 ? `${err.tex.slice(0, 40)}…` : err.tex}</code> can’t be read: {err.message}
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

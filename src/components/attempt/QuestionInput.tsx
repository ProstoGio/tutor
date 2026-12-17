'use client'
import { useT } from '@/components/LangProvider'
import { Check } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { MAX_LONG_ANSWER, MAX_SHORT_ANSWER } from '@/lib/attempts'
import type { AnswerValue, PublicQuestion } from '@/lib/schema'
import { QuestionImage } from '../rich/QuestionImage'
import { RichLine, RichText } from '../rich/RichText'

export function typeHint(q: PublicQuestion): string {
  switch (q.type) {
    case 'single':
      return 'Choose one'
    case 'multiple':
      return 'Choose all that apply'
    case 'short':
      return q.numeric ? 'Number answer' : 'Short answer'
    case 'long':
      return 'Written answer'
  }
}

const letter = (i: number) => String.fromCharCode(65 + i)

interface Props {
  question: PublicQuestion
  value: AnswerValue | undefined
  onChange: (value: AnswerValue | null) => void
  disabled?: boolean
}

/** The question text and the input that fits its type. */
export function QuestionInput({ question: q, value, onChange, disabled }: Props) {
  const t = useT()
  const id = useId()
  return (
    // A fieldset (so "disabled" reaches every input) named by the prompt; the prompt itself is a div
    // because formulas and lists aren't allowed inside a <legend>.
    <fieldset className="qi" disabled={disabled} aria-labelledby={`${id}-prompt`}>
      <div className="qi__prompt" id={`${id}-prompt`}>
        <RichText text={q.prompt} />
      </div>
      {q.image && <QuestionImage image={q.image} />}

      {(q.type === 'single' || q.type === 'multiple') && (
        <div className={`qi__options qi__options--${q.type}`} role={q.type === 'single' ? 'radiogroup' : 'group'} aria-labelledby={`${id}-prompt`}>
          {q.options.map((o, i) => {
            const picked = q.type === 'single' ? value === o.id : Array.isArray(value) && value.includes(o.id)
            return (
              <label key={o.id} className={`qi-opt${picked ? ' is-picked' : ''}`}>
                <input
                  className="qi-opt__input"
                  type={q.type === 'single' ? 'radio' : 'checkbox'}
                  name={`${id}-${q.id}`}
                  checked={picked}
                  onChange={(e) => {
                    if (q.type === 'single') onChange(o.id)
                    else {
                      const cur = Array.isArray(value) ? value : []
                      onChange(e.target.checked ? [...cur, o.id] : cur.filter((x) => x !== o.id))
                    }
                  }}
                />
                <span className={`qi-opt__mark qi-opt__mark--${q.type}`} aria-hidden="true">
                  {picked ? <Check size={14} strokeWidth={3} /> : letter(i)}
                </span>
                <span className="qi-opt__text">
                  <RichLine text={o.text} />
                </span>
              </label>
            )
          })}
          {q.type === 'single' && (
            // Always rendered (hidden when there's nothing to clear) so picking an answer never moves the buttons below.
            <button
              type="button"
              className="qi__clear"
              onClick={() => onChange(null)}
              style={typeof value === 'string' ? undefined : { visibility: 'hidden' }}
            >
              {t('Clear choice')}
            </button>
          )}
        </div>
      )}

      {q.type === 'short' && (
        <div className="qi__short">
          <label className="qi__label" htmlFor={`${id}-short`}>
            {t('Your answer')}
          </label>
          <input
            id={`${id}-short`}
            className="input qi__input"
            type="text"
            inputMode={q.numeric ? 'decimal' : 'text'}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={MAX_SHORT_ANSWER}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onChange(e.target.value)}
            aria-describedby={q.numeric ? `${id}-hint` : undefined}
          />
          {q.numeric && (
            <p className="qi__hint" id={`${id}-hint`}>
              {t('Write the number; units after it are ignored. 3.2·10^5, 3.2e5 and 3,2 are all read correctly.')}
            </p>
          )}
        </div>
      )}

      {q.type === 'long' && <LongAnswer id={`${id}-long`} value={typeof value === 'string' ? value : ''} onChange={onChange} />}
    </fieldset>
  )
}

function LongAnswer({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const t = useT()
  const ref = useRef<HTMLTextAreaElement>(null)
  const [focused, setFocused] = useState(false)

  // Grows with the text instead of scrolling inside a small box.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])

  const near = value.length > MAX_LONG_ANSWER * 0.9
  return (
    <div className="qi__long">
      <label className="qi__label" htmlFor={id}>
        {t('Your answer')}
      </label>
      <textarea
        id={id}
        ref={ref}
        className="textarea qi__textarea"
        rows={6}
        maxLength={MAX_LONG_ANSWER}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      <div className="qi__foot">
        <p className="qi__hint">{t('Your tutor marks written answers by hand, so this one shows as awaiting review after you submit.')}</p>
        {(focused || near) && (
          <p className={`qi__count num${near ? ' is-near' : ''}`}>
            {value.length.toLocaleString('en')} / {MAX_LONG_ANSWER.toLocaleString('en')}
          </p>
        )}
      </div>
    </div>
  )
}

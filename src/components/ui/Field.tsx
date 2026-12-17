'use client'
import { useT } from '../LangProvider'
import { tx } from '../tx'
import { Eye, EyeOff } from 'lucide-react'
import { useId, useState, type ComponentProps, type ReactNode } from 'react'

interface FieldProps {
  label: ReactNode
  hint?: ReactNode
  error?: string
  /** Render-prop gets the ids to wire label, hint and error to the control. */
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode
  className?: string
}

/** Label + control + hint + inline error, with aria wiring done once. */
export function Field({ label, hint, error, children, className }: FieldProps) {
  const t = useT()
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div className={['field', className].filter(Boolean).join(' ')}>
      <label className="field__label" htmlFor={id}>
        {tx(label)}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint && !error && (
        <p className="field__hint" id={hintId}>
          {tx(hint)}
        </p>
      )}
      {error && (
        <p className="field__error" id={errorId}>
          {error && t(error)}
        </p>
      )}
    </div>
  )
}

type InputProps = Omit<ComponentProps<'input'>, 'children'> & { label: ReactNode; hint?: ReactNode; error?: string }

export function TextField({ label, hint, error, className, ...input }: InputProps) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {({ id, describedBy, invalid }) => (
        <input id={id} className="input" aria-describedby={describedBy} aria-invalid={invalid || undefined} {...input} />
      )}
    </Field>
  )
}

export function PasswordField({ label, hint, error, className, ...input }: Omit<InputProps, 'type'>) {
  const t = useT()
  const [shown, setShown] = useState(false)
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {({ id, describedBy, invalid }) => (
        <div className="input-group">
          <input
            id={id}
            className="input"
            type={shown ? 'text' : 'password'}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            spellCheck={false}
            autoCapitalize="none"
            {...input}
          />
          <button
            type="button"
            className="input-group__action"
            onClick={() => setShown((s) => !s)}
            aria-label={shown ? t('Hide password') : t('Show password')}
            aria-pressed={shown}
          >
            {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
      )}
    </Field>
  )
}

type SelectProps = Omit<ComponentProps<'select'>, 'children'> & {
  label: ReactNode
  hint?: ReactNode
  error?: string
  options: { value: string | number; label: string }[]
  placeholder?: string
}

export function SelectField({ label, hint, error, className, options, placeholder, ...select }: SelectProps) {
  const t = useT()
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {({ id, describedBy, invalid }) => (
        <select id={id} className="select" aria-describedby={describedBy} aria-invalid={invalid || undefined} {...select}>
          {placeholder && (
            <option value="" disabled>
              {t(placeholder)}
            </option>
          )}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {t(o.label)}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}

type TextareaProps = Omit<ComponentProps<'textarea'>, 'children'> & { label: ReactNode; hint?: ReactNode; error?: string }

export function TextareaField({ label, hint, error, className, ...textarea }: TextareaProps) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {({ id, describedBy, invalid }) => (
        <textarea id={id} className="textarea" aria-describedby={describedBy} aria-invalid={invalid || undefined} {...textarea} />
      )}
    </Field>
  )
}

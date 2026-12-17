'use client'
import { useLang, useT } from '@/components/LangProvider'
import { useMemo, useState, useTransition } from 'react'
import { updateCalendarSettings } from '@/app/admin/settings/actions'
import { buildCalendar, formatMonthDay, monthLong } from '@/lib/activity'
import { calendarSettingsSchema } from '@/lib/schema'
import { schoolYearLabel, type CalendarSettings, type DayKey, type SchoolYearId } from '@/lib/school-year'
import { ActivityCalendar } from '../profile/ActivityCalendar'
import { Button } from '../ui/Button'
import { useToast } from '../ui/Toast'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

type Key = keyof CalendarSettings

function MonthDayPicker({ id, label, hint, value, error, onChange }: { id: Key; label: string; hint: string; value: string; error?: string; onChange: (v: string) => void }) {
  const [m, d] = value.split('-').map(Number)
  const t = useT()
  const lang = useLang()
  const set = (month: number, day: number) => onChange(`${String(month).padStart(2, '0')}-${String(Math.min(day, DAYS_IN[month - 1])).padStart(2, '0')}`)
  return (
    <fieldset className="md-field" aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}>
      <legend className="field__label">{t(label)}</legend>
      <div className="md-field__row">
        <select className="select" aria-label={`${t(label)}: ${t('day')}`} value={d} onChange={(e) => set(m, Number(e.target.value))} aria-invalid={Boolean(error) || undefined}>
          {Array.from({ length: DAYS_IN[m - 1] }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
        <select className="select" aria-label={`${t(label)}: ${t('month')}`} value={m} onChange={(e) => set(Number(e.target.value), d)} aria-invalid={Boolean(error) || undefined}>
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>
              {monthLong(i + 1, lang)}
            </option>
          ))}
        </select>
      </div>
      <p id={`${id}-hint`} className="field__hint">
        {t(hint)}
      </p>
      {error && (
        <p id={`${id}-error`} className="field__error" role="alert">
          {t(error)}
        </p>
      )}
    </fieldset>
  )
}

/** Summer break and semester split, with a live preview of how every student's calendar will look. */
export function CalendarSettingsForm({ initial, yearId, today }: { initial: CalendarSettings; yearId: SchoolYearId; today: DayKey }) {
  const t = useT()
  const lang = useLang()
  const toast = useToast()
  const [values, setValues] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({})
  const [pending, startTransition] = useTransition()

  const check = calendarSettingsSchema.safeParse(values)
  const blocks = useMemo(() => (check.success ? buildCalendar(yearId, values, new Map(), today) : null), [check.success, yearId, values, today])
  const dirty = (Object.keys(values) as Key[]).some((k) => values[k] !== saved[k])

  const update = (k: Key) => (v: string) => {
    setValues((s) => ({ ...s, [k]: v }))
    setErrors({})
  }

  function save() {
    if (!check.success) {
      const issue = check.error.issues[0]
      setErrors({ [String(issue.path[0]) as Key]: issue.message })
      return
    }
    startTransition(async () => {
      const res = await updateCalendarSettings(values)
      if (res.ok) {
        setSaved(values)
        toast(t('Calendar settings saved. Every student’s calendar uses them now.'))
      } else {
        if (res.field) setErrors({ [res.field as Key]: res.error })
        toast(res.error, 'error')
      }
    })
  }

  const liveError = !check.success ? check.error.issues[0] : null
  const fieldError = (k: Key) => errors[k] ?? (liveError && liveError.path[0] === k ? liveError.message : undefined)

  return (
    <div className="settings">
      <div className="admin-card settings__form glow-card">
        <h2 className="admin-card__title">{t('School calendar')}</h2>
        <div className="settings__fields">
          <MonthDayPicker id="summerStart" label="Summer break starts" hint="No lessons from this day" value={values.summerStart} error={fieldError('summerStart')} onChange={update('summerStart')} />
          <MonthDayPicker id="summerEnd" label="Summer break ends" hint="Last day of the break (inclusive)" value={values.summerEnd} error={fieldError('summerEnd')} onChange={update('summerEnd')} />
          <MonthDayPicker id="semesterTwoStart" label="Semester two starts" hint="Where the calendar is split in two" value={values.semesterTwoStart} error={fieldError('semesterTwoStart')} onChange={update('semesterTwoStart')} />
        </div>
        <div className="settings__actions">
          <Button variant="primary" onClick={save} loading={pending} loadingText="Saving…" disabled={!dirty}>
            Save calendar settings
          </Button>
          {dirty && (
            <Button variant="ghost" onClick={() => {
                setValues(saved)
                setErrors({})
              }} disabled={pending}>
              Discard changes
            </Button>
          )}
          <p className="settings__status" aria-live="polite">
            {dirty ? t('Unsaved changes') : t('Saved: summer {from} – {to}', { from: formatMonthDay(saved.summerStart, lang), to: formatMonthDay(saved.summerEnd, lang) })}
          </p>
        </div>
      </div>

      <div className="admin-card cal-card glow-card">
        <div className="admin-card__bar">
          <h2 className="admin-card__title">{t('Preview, {year}', { year: schoolYearLabel(yearId) })}</h2>
          <span className="admin-card__note">{t('How every student’s calendar will look')}</span>
        </div>
        {blocks ? (
          <ActivityCalendar blocks={blocks} label={t('Preview of the {year} calendar', { year: schoolYearLabel(yearId) })} selected={null} onSelect={() => {}} />
        ) : (
          <p className="admin-empty">{t('Fix the dates above to see the preview.')}</p>
        )}
      </div>
    </div>
  )
}

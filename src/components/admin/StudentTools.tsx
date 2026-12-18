'use client'
import { useLang, useT } from '@/components/LangProvider'
import { AnimatePresence, motion } from 'motion/react'
import { Lock, Plus, Trash2, UserMinus } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { removeStudentAction, saveScheduleAction, saveTutorNotesAction, setAttendingAction } from '@/app/admin/students/actions'
import { formatDayLong } from '@/lib/activity'
import { WEEKDAYS, type Slot } from '@/lib/schedule'
import { schoolYearLabel, semesterOf, type CalendarSettings, type SchoolYearId } from '@/lib/school-year'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/Dialog'
import { useToast } from '../ui/Toast'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/* ---------- weekly schedule (the student sees it too) ---------- */

export function ScheduleEditor({ uid, initial, name }: { uid: string; initial: Slot[]; name: string }) {
  const toast = useToast()
  const t = useT()
  const router = useRouter()
  const [saved, setSaved] = useState(initial)
  const [slots, setSlots] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = !same(slots, saved)

  const set = (i: number, patch: Partial<Slot>) => setSlots((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)))

  function add() {
    const last = slots[slots.length - 1]
    setSlots((all) => [...all, last ? { ...last, weekday: (last.weekday + 2) % 7 } : { weekday: 0, start: '16:00', end: '17:00' }])
  }

  async function save() {
    setBusy(true)
    setError(null)
    const res = await saveScheduleAction(uid, slots)
    setBusy(false)
    if (!res.ok) return setError(res.error)
    setSlots(res.data)
    setSaved(res.data)
    toast(t('Schedule saved. {name} sees it on their profile.', { name }))
    router.refresh()
  }

  return (
    <section className="tools-card glow-card" aria-labelledby="sched-edit-title">
      <div className="tools-card__head">
        <h2 className="tools-card__title" id="sched-edit-title">
          {t('Lesson schedule')}
        </h2>
        <p className="tools-card__lede">{t('Weekly lesson times. {name} sees these on their profile.', { name })}</p>
      </div>

      {slots.length === 0 ? (
        <p className="tools-card__empty">{t('No lessons yet.')}</p>
      ) : (
        <ul className="slots">
          <AnimatePresence initial={false}>
            {slots.map((s, i) => (
              <motion.li
                key={i}
                className="slot"
                layout="position"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
              >
                <select className="select slot__day" value={s.weekday} aria-label={t('Lesson {n}: day', { n: i + 1 })} onChange={(e) => set(i, { weekday: Number(e.target.value) })}>
                  {WEEKDAYS.map((d, wd) => (
                    <option key={d} value={wd}>
                      {t(d)}
                    </option>
                  ))}
                </select>
                <input className="input slot__time num" type="time" step={300} value={s.start} aria-label={t('Lesson {n}: starts', { n: i + 1 })} onChange={(e) => set(i, { start: e.target.value })} />
                <span className="slot__dash" aria-hidden="true">
                  –
                </span>
                <input className="input slot__time num" type="time" step={300} value={s.end} aria-label={t('Lesson {n}: ends', { n: i + 1 })} onChange={(e) => set(i, { end: e.target.value })} />
                <Button variant="ghost" iconOnly aria-label={t('Remove lesson {n}', { n: i + 1 })} onClick={() => setSlots((all) => all.filter((_, j) => j !== i))}>
                  <Trash2 size={16} aria-hidden="true" />
                </Button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {error && (
        <p className="tools-card__error" role="alert">
          {t(error)}
        </p>
      )}
      <div className="tools-card__foot">
        <Button size="sm" variant="ghost" icon={<Plus size={16} aria-hidden="true" />} onClick={add} disabled={slots.length >= 14}>
          Add lesson
        </Button>
        <Button size="sm" variant="primary" onClick={save} disabled={!dirty} loading={busy} loadingText="Saving…">
          Save schedule
        </Button>
      </div>
    </section>
  )
}

/* ---------- private notes: start dates and notes (tutor only) ---------- */

export interface NotesValue {
  firstLessonOn: string
  yearStarts: Record<string, string>
  notes: string
}

export function TutorNotesForm({
  uid,
  initial,
  years,
  settings,
}: {
  uid: string
  initial: NotesValue
  years: SchoolYearId[]
  settings: CalendarSettings
}) {
  const toast = useToast()
  const t = useT()
  const lang = useLang()
  const [saved, setSaved] = useState(initial)
  const [value, setValue] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = !same(value, saved)

  async function save() {
    setBusy(true)
    setError(null)
    const res = await saveTutorNotesAction(uid, value)
    setBusy(false)
    if (!res.ok) return setError(res.error)
    setSaved(value)
    toast(t('Private notes saved.'))
  }

  const newestFirst = [...years].reverse()

  return (
    <section className="tools-card tools-card--private glow-card" aria-labelledby="notes-title">
      <div className="tools-card__head">
        <h2 className="tools-card__title" id="notes-title">
          <Lock size={16} aria-hidden="true" /> {t('Private notes')}
        </h2>
        <p className="tools-card__lede">{t('Only you see these. The student never does.')}</p>
      </div>

      <div className="notes-grid">
        <label className="notes-field">
          <span className="notes-field__label">{t('First lesson with you')}</span>
          <input className="input num" type="date" value={value.firstLessonOn} onChange={(e) => setValue((v) => ({ ...v, firstLessonOn: e.target.value }))} />
          <span className="notes-field__hint">{value.firstLessonOn ? formatDayLong(value.firstLessonOn, lang) : t('Not set')}</span>
        </label>
        {newestFirst.map((y) => {
          const day = value.yearStarts[y] ?? ''
          const start = Number(y.slice(0, 4))
          return (
            <label key={y} className="notes-field">
              <span className="notes-field__label">{t('Started lessons in {year}', { year: schoolYearLabel(y) })}</span>
              <input
                className="input num"
                type="date"
                min={`${start}-09-01`}
                max={`${start + 1}-08-31`}
                value={day}
                onChange={(e) => setValue((v) => ({ ...v, yearStarts: { ...v.yearStarts, [y]: e.target.value } }))}
              />
              <span className="notes-field__hint">{day ? `${formatDayLong(day, lang)}, ${t('Semester {n}', { n: semesterOf(day, settings) })}` : t('Not set')}</span>
            </label>
          )
        })}
      </div>

      <label className="notes-field notes-field--wide">
        <span className="notes-field__label">{t('Notes')}</span>
        <textarea className="textarea" rows={3} maxLength={5000} value={value.notes} onChange={(e) => setValue((v) => ({ ...v, notes: e.target.value }))} />
      </label>

      {error && (
        <p className="tools-card__error" role="alert">
          {t(error)}
        </p>
      )}
      <div className="tools-card__foot">
        <span />
        <Button size="sm" variant="primary" onClick={save} disabled={!dirty} loading={busy} loadingText="Saving…">
          Save notes
        </Button>
      </div>
    </section>
  )
}

/* ---------- removing the student ---------- */

/** Attending / no longer attending. Not attending: hidden from the roster unless filtered, no new quizzes. */
export function AttendingSwitch({ uid, attending: initial }: { uid: string; attending: boolean }) {
  const toast = useToast()
  const t = useT()
  const router = useRouter()
  const [attending, setAttending] = useState(initial)
  const [busy, setBusy] = useState(false)

  async function choose(next: boolean) {
    if (next === attending || busy) return
    setAttending(next)
    setBusy(true)
    const res = await setAttendingAction(uid, next)
    setBusy(false)
    if (!res.ok) {
      setAttending(!next)
      return toast(res.error, 'error')
    }
    toast(next ? t('Marked as attending.') : t('Marked as not attending. New quizzes are closed for them.'))
    router.refresh()
  }

  return (
    <section className="admin-card attending" aria-labelledby="attending-title">
      <div>
        <h2 className="admin-card__title" id="attending-title">
          {t('Attendance')}
        </h2>
        <p className="attending__text">{t('Students who no longer attend keep their history, can’t start new quizzes and only show under the “Not attending” filter.')}</p>
      </div>
      <div className="years" role="group" aria-labelledby="attending-title" data-pending={busy || undefined}>
        {[true, false].map((value) => (
          <button key={String(value)} type="button" className="years__option" aria-pressed={attending === value} onClick={() => choose(value)}>
            {attending === value && <motion.span layoutId="attending-pill" className="years__pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} aria-hidden="true" />}
            <span className="years__label">{value ? t('Attending') : t('Not attending')}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

export function RemoveStudent({ uid, name }: { uid: string; name: string }) {
  const toast = useToast()
  const t = useT()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function remove() {
    setBusy(true)
    const res = await removeStudentAction(uid)
    setBusy(false)
    setOpen(false)
    if (!res.ok) return toast(res.error, 'error')
    toast(t('{name} was removed.', { name: res.data.name || t('The student') }))
    router.replace('/admin/students')
    router.refresh()
  }

  return (
    <section className="danger-zone" aria-labelledby="danger-title">
      <div>
        <h2 className="danger-zone__title" id="danger-title">
          {t('Remove student')}
        </h2>
        <p className="danger-zone__text">{t('Deletes their account, profile, quiz answers and statistics. They can register again later as a new student.')}</p>
      </div>
      <Button variant="danger" icon={<UserMinus size={16} aria-hidden="true" />} onClick={() => setOpen(true)}>
        {t('Remove {name}', { name })}
      </Button>
      <ConfirmDialog
        open={open}
        title={t('Remove {name}?', { name })}
        confirmLabel="Remove student"
        danger
        busy={busy}
        onConfirm={remove}
        onCancel={() => setOpen(false)}
      >
        {t('Their sign-in, profile, contact details, private notes, quiz attempts and statistics are deleted for good. This can’t be undone.')}
      </ConfirmDialog>
    </section>
  )
}

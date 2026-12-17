import { CalendarClock } from 'lucide-react'
import { WEEKDAYS, type Slot } from '@/lib/schedule'
import type { T } from '@/lib/i18n'

/** Weekly lessons with the tutor, one row per weekday. Read-only; the tutor edits it on the student's page. */
export function ScheduleCard({ slots, viewer = 'self', t }: { slots: Slot[]; viewer?: 'self' | 'admin'; t: T }) {
  const days = WEEKDAYS.map((name, wd) => ({ name, wd, slots: slots.filter((s) => s.weekday === wd) })).filter((d) => d.slots.length)
  return (
    <section className="sched glow-card" aria-labelledby="sched-title">
      <h2 className="sched__title" id="sched-title">
        <CalendarClock size={18} aria-hidden="true" /> {t('Lesson schedule')}
      </h2>
      {days.length === 0 ? (
        <p className="sched__empty">{viewer === 'self' ? t('Your tutor hasn’t added your lesson times yet.') : t('No lesson times yet.')}</p>
      ) : (
        <ul className="sched__days">
          {days.map((d) => (
            <li key={d.wd} className="sched__day">
              <span className="sched__name">{t(d.name)}</span>
              <span className="sched__times">
                {d.slots.map((s) => (
                  <span key={s.start} className="sched__time num">
                    {s.start}–{s.end}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

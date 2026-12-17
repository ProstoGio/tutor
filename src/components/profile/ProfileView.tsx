'use client'
import { useLang, useT } from '@/components/LangProvider'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition, type ReactNode } from 'react'
import { buildCalendar, countsByDay, plural, summarizeYear, type ActivityItem } from '@/lib/activity'
import { schoolYearLabel, type CalendarSettings, type DayKey, type SchoolYearId } from '@/lib/school-year'
import { StudentAvatar } from '../brand'
import { Reveal } from '../motion/Reveal'
import { ActivityCalendar } from './ActivityCalendar'
import { ActivityList } from './ActivityList'
import { CountUp } from './CountUp'
import { StatsPanel } from './StatsPanel'
import { YearSwitcher } from './YearSwitcher'

export interface ProfileViewProps {
  person: { name: string; surname: string; email: string; grade: number }
  years: SchoolYearId[]
  yearId: SchoolYearId
  /** Grade the student was in during the selected year (null if unknown). */
  yearGrade: number | null
  isCurrentYear: boolean
  settings: CalendarSettings
  today: DayKey
  activity: ActivityItem[]
  /** Who is looking: the student themself, or the tutor (admin) viewing a student. Changes wording only. */
  viewer?: 'self' | 'admin'
  /** Extra panel beside the identity row (the admin's private contact card). */
  aside?: ReactNode
}

/** The student activity centre: who, the year's calendar, its quizzes and its statistics.
 *  The year comes from the URL (?year=), so switching re-reads that year on the server;
 *  picking a day only filters what is already here. */
export function ProfileView(props: ProfileViewProps) {
  const { person, years, yearId, yearGrade, isCurrentYear, settings, today, activity, viewer = 'self', aside } = props
  const t = useT()
  const lang = useLang()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [selection, setSelection] = useState<{ year: SchoolYearId; day: DayKey } | null>(null)
  const day = selection?.year === yearId ? selection.day : null

  const blocks = useMemo(() => buildCalendar(yearId, settings, countsByDay(activity), today), [yearId, settings, activity, today])
  const summary = useMemo(() => summarizeYear(yearId, activity, settings, today), [yearId, activity, settings, today])
  const yearLabel = schoolYearLabel(yearId)

  function changeYear(y: SchoolYearId) {
    startTransition(() => router.push(`?year=${y}`, { scroll: false }))
  }

  return (
    <div className="profile container">
      <Reveal className="who">
        <div className="who__avatar">
          <StudentAvatar size={72} label={t('Student avatar')} />
        </div>
        <div className="who__text">
          <h1 className="who__name">
            {person.name} {person.surname}
          </h1>
          <p className="who__meta">
            <span>{t('Grade {n}', { n: person.grade })}</span>
            <span>{person.email}</span>
          </p>
        </div>
        <div className="who__rating">
          <span className="who__rating-value num">
            <CountUp value={summary.rating} />
          </span>
          <span className="who__rating-label">{t('rating in {year}', { year: yearLabel })}</span>
        </div>
      </Reveal>
      {aside}

      <section className="profile__section" aria-labelledby="activity-title">
        <div className="profile__bar">
          <div>
            <h2 id="activity-title" className="profile__h2">
              {t('Activity')}
            </h2>
            <p className="profile__lede">
              {[
                `${yearLabel}${isCurrentYear ? ` (${t('this school year')})` : ''}`,
                yearGrade ? t('grade {n}', { n: yearGrade }) : null,
                summary.completed
                  ? t('{quizzes} on {days}', { quizzes: plural(summary.completed, 'quiz', 'quizzes', lang), days: plural(summary.activeDays, 'day', undefined, lang) })
                  : t('no quizzes finished yet'),
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
          </div>
          {years.length > 1 && <YearSwitcher years={years} value={yearId} onChange={changeYear} />}
        </div>

        <div className="profile__year" data-pending={pending || undefined} aria-busy={pending || undefined}>
          <div className="cal-card glow-card" key={yearId}>
            <ActivityCalendar
              blocks={blocks}
              label={t('Activity calendar, {year}', { year: yearLabel })}
              selected={day}
              onSelect={(d) => setSelection(d ? { year: yearId, day: d } : null)}
            />
          </div>

          <ActivityList key={`list-${yearId}`} items={activity} day={day} onClearDay={() => setSelection(null)} yearLabel={yearLabel} viewer={viewer} />
        </div>
      </section>

      <section className="profile__section" aria-labelledby="stats-title" data-pending={pending || undefined}>
        <div className="profile__bar">
          <div>
            <h2 id="stats-title" className="profile__h2">
              {t('Statistics')}
            </h2>
            <p className="profile__lede">{viewer === 'self' ? t('From every quiz you finished in {year}', { year: yearLabel }) : t('From every quiz {name} finished in {year}', { name: person.name, year: yearLabel })}</p>
          </div>
        </div>
        <StatsPanel key={`stats-${yearId}`} s={summary} yearLabel={yearLabel} viewer={viewer} />
      </section>
    </div>
  )
}

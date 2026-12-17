'use client'
import { useT } from '@/components/LangProvider'
import {
  CalendarDays,
  ChartNoAxesColumn,
  Filter,
  History,
  ListChecks,
  Lock,
  NotebookPen,
  RotateCcw,
  Ruler,
  SunMedium,
  Timer,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { GlowCard } from '../motion/GlowCard'

interface Feature {
  icon: LucideIcon
  title: string
  body: string
}

const TABS: { id: 'students' | 'tutor'; label: string; features: Feature[] }[] = [
  {
    id: 'students',
    label: 'For students',
    features: [
      { icon: CalendarDays, title: 'A calendar for the whole year', body: 'Every day you practise turns green. Switch school years to compare.' },
      { icon: ChartNoAxesColumn, title: 'Statistics for the year you pick', body: 'Average and best score, correct answers and time spent, from your real attempts.' },
      { icon: Filter, title: 'Quizzes sorted by topic', body: 'Choose a topic, then any subtopics: kinematics, optics, capacitors…' },
      { icon: Zap, title: 'Marked the moment you submit', body: 'See your score, what you got right and how long it took, straight away.' },
      { icon: Timer, title: 'Pick up where you left off', body: 'Closed the tab mid-quiz? Your answers and remaining time are still there.' },
      { icon: History, title: 'Every attempt kept for review', body: 'Open a finished quiz to see your answers next to the correct ones.' },
    ],
  },
  {
    id: 'tutor',
    label: 'For your tutor',
    features: [
      { icon: NotebookPen, title: 'Build a quiz like a form', body: 'Single and multiple choice, short answers and written explanations.' },
      { icon: Ruler, title: 'Numeric answers with tolerance', body: '9.8, 9,81 and 9.8 m/s² can all count. You decide how close is close enough.' },
      { icon: Lock, title: 'Private notes on each student', body: 'Schedules, start dates and notes that only you can see.' },
      { icon: RotateCcw, title: 'Resets that keep history', body: 'Let a student retake a quiz without losing their earlier attempt.' },
      { icon: SunMedium, title: 'School years handled for you', body: 'Grades move up on 1 September, Tbilisi time, and summer is greyed out.' },
      { icon: ListChecks, title: 'Requests in one place', body: 'Students moving into 12th grade ask first; you confirm.' },
    ],
  },
]

/** Audience switcher: an accessible tablist with a sliding glass pill and a staggered card grid. */
export function FeatureTabs() {
  const tr = useT()
  const [active, setActive] = useState(0)
  const baseId = useId()
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const last = TABS.length - 1
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? last : e.key === 'ArrowRight' ? (active === last ? 0 : active + 1) : active === 0 ? last : active - 1
    setActive(next)
    tabRefs.current[next]?.focus()
  }

  const tab = TABS[active]

  return (
    <div className="ftabs">
      <div className="ftabs__list" role="tablist" aria-label={tr('Features by audience')} onKeyDown={onKeyDown}>
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${t.id}`}
            aria-selected={i === active}
            aria-controls={`${baseId}-panel`}
            tabIndex={i === active ? 0 : -1}
            className="ftabs__tab"
            onClick={() => setActive(i)}
          >
            {i === active && <motion.span layoutId={`${baseId}-pill`} className="ftabs__pill" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
            <span className="ftabs__label">{tr(t.label)}</span>
          </button>
        ))}
      </div>

      <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${tab.id}`}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.ul
            key={tab.id}
            className="feature-grid"
            initial="hidden"
            animate="shown"
            exit="exit"
            variants={{
              hidden: {},
              shown: { transition: { staggerChildren: 0.045 } },
              exit: { opacity: 0, transition: { duration: 0.12 } },
            }}
          >
            {tab.features.map((f) => (
              <motion.li
                key={f.title}
                variants={{
                  hidden: { opacity: 0, y: 14, scale: 0.98 },
                  shown: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 260, damping: 24 } },
                }}
              >
                <GlowCard className="feature-card">
                  <span className="feature-card__icon" aria-hidden="true">
                    <f.icon size={20} />
                  </span>
                  <h3 className="feature-card__title">{tr(f.title)}</h3>
                  <p className="feature-card__body">{tr(f.body)}</p>
                </GlowCard>
              </motion.li>
            ))}
          </motion.ul>
        </AnimatePresence>
      </div>
    </div>
  )
}

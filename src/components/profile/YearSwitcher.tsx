'use client'
import { useT } from '@/components/LangProvider'
import { motion } from 'motion/react'
import { schoolYearLabel, type SchoolYearId } from '@/lib/school-year'

/** School-year selector: a glass segmented control whose highlight slides to the chosen year.
 *  Each option is a real link (?year=…), so a year can be bookmarked or opened in a new tab. */
export function YearSwitcher({
  years,
  value,
  onChange,
}: {
  years: SchoolYearId[]
  value: SchoolYearId
  onChange: (year: SchoolYearId) => void
}) {
  const t = useT()
  return (
    <nav className="years" aria-label={t('School year')}>
      {[...years].reverse().map((y) => {
        const active = y === value
        return (
          <a
            key={y}
            href={`?year=${y}`}
            className="years__option"
            aria-current={active ? 'page' : undefined}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
              e.preventDefault()
              if (!active) onChange(y)
            }}
          >
            {active && (
              <motion.span
                layoutId="year-pill"
                className="years__pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                aria-hidden="true"
              />
            )}
            <span className="years__label num">{schoolYearLabel(y)}</span>
          </a>
        )
      })}
    </nav>
  )
}

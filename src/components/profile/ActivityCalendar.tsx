'use client'
import { useLang, useT } from '@/components/LangProvider'
import { createPortal } from 'react-dom'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { formatDayLong, plural, type CalendarBlock, type CalendarCell } from '@/lib/activity'
import type { Lang, T } from '@/lib/i18n'
import type { DayKey } from '@/lib/school-year'

interface Props {
  blocks: CalendarBlock[]
  label: string
  selected: DayKey | null
  onSelect: (day: DayKey | null) => void
}

interface Tip {
  text: string
  x: number
  y: number
}

const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', '']

function describe(c: CalendarCell, t: T, lang: Lang): string {
  const when = formatDayLong(c.day, lang)
  if (c.count > 0) return t('{n} on {day}', { n: plural(c.count, 'activity', 'activities', lang), day: when })
  return c.summer ? t('No activity · summer break · {day}', { day: when }) : t('No activity · {day}', { day: when })
}

/** The school year as day squares, GitHub-style. Active days are buttons (click to see that day's
 *  quizzes); empty days are inert. One roving tab stop: arrow keys jump between active days. */
export function ActivityCalendar({ blocks, label, selected, onSelect }: Props) {
  const t = useT()
  const lang = useLang()
  const scroller = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<Tip | null>(null)

  const cells = useMemo(() => blocks.flatMap((b) => b.cells), [blocks])
  const active = useMemo(() => cells.filter((c) => c.count > 0).map((c) => c.day), [cells])
  const byDay = useMemo(() => new Map(cells.map((c) => [c.day, c])), [cells])
  const tabStop = selected && active.includes(selected) ? selected : active[active.length - 1]

  // On narrow screens the calendar scrolls sideways; start with today (or the last day) in view.
  useEffect(() => {
    const el = scroller.current
    if (!el || el.scrollWidth <= el.clientWidth) return
    const target = el.querySelector<HTMLElement>('[data-today="true"]') ?? el.querySelector<HTMLElement>('[data-day]:last-of-type')
    if (target) el.scrollLeft = target.offsetLeft - el.clientWidth / 2
  }, [blocks])

  useEffect(() => {
    if (!tip) return
    const hide = () => setTip(null)
    window.addEventListener('scroll', hide, { passive: true, capture: true })
    return () => window.removeEventListener('scroll', hide, { capture: true })
  }, [tip])

  function show(el: HTMLElement) {
    const c = byDay.get(el.dataset.day ?? '')
    if (!c) return
    const r = el.getBoundingClientRect()
    setTip({ text: describe(c, t, lang), x: r.left + r.width / 2, y: r.top })
  }

  function onPointerOver(e: PointerEvent) {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-day]')
    if (el) show(el)
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const i = active.indexOf(e.currentTarget.dataset.day ?? '')
    const next =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? active[i + 1]
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? active[i - 1]
          : e.key === 'Home'
            ? active[0]
            : e.key === 'End'
              ? active[active.length - 1]
              : undefined
    if (!next) return
    e.preventDefault()
    const btn = scroller.current?.querySelector<HTMLButtonElement>(`button[data-day="${next}"]`)
    btn?.focus()
    if (btn) show(btn)
  }

  // Global column index of each block's first week, for the left-to-right entrance stagger.
  const starts = blocks.map((_, i) => blocks.slice(0, i).reduce((n, b) => n + b.columns, 0))
  return (
    <div className="cal" role="group" aria-label={label} onPointerLeave={() => setTip(null)}>
      <div className="cal__scroll" ref={scroller} onPointerOver={onPointerOver}>
        <div className="cal__weekdays" aria-hidden="true">
          {WEEKDAYS.map((d, i) => (
            <span key={i}>{d ? t(d) : ''}</span>
          ))}
        </div>
        {blocks.map((block, bi) => {
          const start = starts[bi]
          return (
            <div key={block.semester} className="cal__block" style={{ '--cols': block.columns } as CSSProperties}>
              <div className="cal__head" aria-hidden="true">
                <span className="cal__semester">{t('Semester {n}', { n: block.semester })}</span>
                <div className="cal__months">
                  {block.months.map((m) => (
                    <span key={m.col} style={{ gridColumn: m.col + 1 }}>
                      {t(m.label)}
                    </span>
                  ))}
                </div>
              </div>
              <div className="cal__grid">
                {block.cells.map((c) => {
                  const style = { gridColumn: c.col + 1, gridRow: c.row + 1, '--d': start + c.col } as CSSProperties
                  const common = {
                    'data-day': c.day,
                    'data-level': c.level,
                    'data-summer': c.summer || undefined,
                    'data-future': c.future || undefined,
                    'data-today': c.today || undefined,
                    style,
                  }
                  if (c.count === 0) return <span key={c.day} className="cal__cell" aria-hidden="true" {...common} />
                  return (
                    <button
                      key={c.day}
                      type="button"
                      className="cal__cell cal__cell--active"
                      aria-label={describe(c, t, lang)}
                      aria-pressed={selected === c.day}
                      tabIndex={c.day === tabStop ? 0 : -1}
                      onClick={() => onSelect(selected === c.day ? null : c.day)}
                      onKeyDown={onKeyDown}
                      onFocus={(e) => show(e.currentTarget)}
                      onBlur={() => setTip(null)}
                      {...common}
                    />
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      <div className="cal__legend">
        <span className="cal__scale" aria-hidden="true">
          {t('Less')}
          {[0, 1, 2, 3].map((l) => (
            <span key={l} className="cal__cell cal__cell--legend" data-level={l} />
          ))}
          {t('More')}
        </span>
        <span className="cal__key">
          <span className="cal__cell cal__cell--legend" data-summer="true" aria-hidden="true" />
          {t('Summer break')}
        </span>
        <span className="cal__hint">{active.length ? t('Select a green day to see its quizzes') : ''}</span>
      </div>

      {/* Portalled to <body>: the glass card's backdrop-filter would otherwise become the
          containing block for position: fixed and the tooltip would land in the wrong place. */}
      {tip &&
        createPortal(
          <div className="cal__tip" role="presentation" style={{ left: tip.x, top: tip.y }}>
            {tip.text}
          </div>,
          document.body,
        )}
    </div>
  )
}

'use client'
import { useT } from '@/components/LangProvider'
import { motion, useReducedMotion } from 'motion/react'

/* The landing page's one orchestrated moment: projectiles traced on graph paper land on squares of an
   activity calendar and light them up — practice becoming visible progress. Plays once (~4 s), then rests.
   Under prefers-reduced-motion the final frame is shown immediately. */

const W = 600
const H = 420
const GROUND = 236
const LAUNCH = { x: 40, y: GROUND - 4 }
const CELL = 18
const GAP = 4
const GRID = { x: 250, y: GROUND + 6, cols: 14, rows: 7 }

const cellX = (c: number) => GRID.x + c * (CELL + GAP)
const cellY = (r: number) => GRID.y + r * (CELL + GAP)

/** Deterministic "history" so server and client render identically. */
function historyLevel(c: number, r: number): 0 | 1 | 2 | 3 {
  if (r >= 5) return 0 // weekend rows mostly empty
  const h = (c * 7 + r * 13 + ((c * r) % 5)) % 17
  if (h < 7) return 0
  if (h < 12) return 1
  if (h < 15) return 2
  return 3
}

const THROWS = [
  { col: 3, apex: 92, level: 2 as const, label: 'θ = 38°' },
  { col: 7, apex: 128, level: 3 as const, label: 'θ = 45°' },
  { col: 10, apex: 150, level: 2 as const, label: 'θ = 47°' },
  { col: 13, apex: 168, level: 3 as const, label: 'θ = 51°' },
]

const fill = ['transparent', 'var(--act-1)', 'var(--act-2)', 'var(--act-3)']

export function HeroPlot() {
  const t = useT()
  const reduce = useReducedMotion()
  const step = 0.85

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="hero-plot" role="img" aria-labelledby="hero-plot-title">
      <title id="hero-plot-title">
        {t('Projectile trajectories on graph paper, each landing on a day of an activity calendar and turning it green')}
      </title>
      <defs>
        <pattern id="minor" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M12 0H0V12" fill="none" stroke="var(--grid)" strokeWidth="1" />
        </pattern>
        <pattern id="major" width="60" height="60" patternUnits="userSpaceOnUse">
          <rect width="60" height="60" fill="url(#minor)" />
          <path d="M60 0H0V60" fill="none" stroke="var(--rule)" strokeWidth="1" />
        </pattern>
      </defs>

      <rect width={W} height={H} rx="12" fill="var(--paper-raised)" />
      <rect width={W} height={H} rx="12" fill="url(#major)" />

      {/* Axes */}
      <path d={`M24 ${GROUND} H${W - 20}`} stroke="var(--ink)" strokeWidth="1.25" />
      <path d={`M24 ${GROUND} V24`} stroke="var(--ink)" strokeWidth="1.25" />
      <text x="30" y="36" className="hero-plot__axis">
        y
      </text>
      <text x={W - 34} y={GROUND - 8} className="hero-plot__axis">
        x
      </text>

      {/* Equation of the trajectory, set the way a textbook would */}
      <text className="hero-plot__eq">
        <tspan x="40" y={GROUND + 40}>
          y = x tan θ
        </tspan>
        <tspan x="58" y={GROUND + 68}>
          − g x² / (2v₀² cos² θ)
        </tspan>
      </text>

      {/* Calendar: history squares */}
      {Array.from({ length: GRID.cols }, (_, c) =>
        Array.from({ length: GRID.rows }, (_, r) => {
          const level = historyLevel(c, r)
          const isTarget = r === 0 && THROWS.some((t) => t.col === c)
          return (
            <rect
              key={`${c}-${r}`}
              x={cellX(c)}
              y={cellY(r)}
              width={CELL}
              height={CELL}
              rx="3"
              fill={isTarget ? 'transparent' : fill[level]}
              stroke={level === 0 || isTarget ? 'var(--rule)' : 'none'}
            />
          )
        }),
      )}

      {/* Launcher */}
      <circle cx={LAUNCH.x} cy={LAUNCH.y} r="4" fill="var(--ink)" />

      {THROWS.map((t, i) => {
        const x1 = cellX(t.col) + CELL / 2
        const y1 = GROUND
        const cx = (LAUNCH.x + x1) / 2
        const cy = LAUNCH.y - 2 * t.apex
        const d = `M${LAUNCH.x} ${LAUNCH.y} Q${cx} ${cy} ${x1} ${y1}`
        const delay = 0.3 + i * step
        return (
          <g key={t.col}>
            <motion.path
              d={d}
              fill="none"
              stroke="var(--prussian)"
              strokeWidth="1.5"
              strokeLinecap="round"
              initial={reduce ? false : { pathLength: 0, opacity: 0.9 }}
              animate={{ pathLength: 1, opacity: 0.55 }}
              transition={{ pathLength: { duration: 0.7, delay, ease: [0.33, 0, 0.67, 1] }, opacity: { delay: delay + 0.9, duration: 0.6 } }}
            />
            <motion.text
              x={cx + 8}
              y={LAUNCH.y - t.apex - 4}
              className="hero-plot__label"
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: delay + 0.3, duration: 0.3 }}
            >
              {t.label}
            </motion.text>
            <motion.rect
              x={cellX(t.col)}
              y={cellY(0)}
              width={CELL}
              height={CELL}
              rx="3"
              fill={fill[t.level]}
              initial={reduce ? false : { opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: delay + 0.68, type: 'spring', stiffness: 520, damping: 22 }}
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            />
          </g>
        )
      })}

      {/* Legend */}
      <g transform={`translate(${GRID.x} ${H - 14})`} className="hero-plot__legend">
        {/* "Less" ends where the squares start, so a longer word (ნაკლები) never runs into them. */}
        <text x="-6" y="0" textAnchor="end">
          {t('Less')}
        </text>
        {fill.map((f, i) => (
          <rect key={i} x={i * 16} y="-10" width="12" height="12" rx="2.5" fill={f} stroke={i === 0 ? 'var(--rule)' : 'none'} />
        ))}
        <text x={4 * 16 + 4} y="0">
          {t('More')}
        </text>
      </g>
    </svg>
  )
}

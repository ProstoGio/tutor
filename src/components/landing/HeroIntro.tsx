'use client'
import { motion, useMotionValue, useSpring, useTransform, type Variants } from 'motion/react'
import type { PointerEvent, ReactNode } from 'react'

/* The page-load moment: the headline lines rise in sequence, then the copy and buttons follow.
   It runs once, alongside the trajectories being drawn in the plot. */

const lineVariants: Variants = {
  hidden: { opacity: 0, y: '0.45em' },
  shown: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 170, damping: 22, delay: 0.08 + i * 0.09 },
  }),
}

export function HeroHeadline({ lines, id }: { lines: string[]; id: string }) {
  return (
    <h1 id={id} className="hero__title">
      {lines.map((line, i) => (
        <motion.span key={line} className="hero__line" custom={i} variants={lineVariants} initial="hidden" animate="shown">
          {line}
        </motion.span>
      ))}
    </h1>
  )
}

export function HeroFade({ children, delay, className }: { children: ReactNode; delay: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 170, damping: 24, delay }}
    >
      {children}
    </motion.div>
  )
}

/** Tilts its child a few degrees toward the pointer, springing back when the pointer leaves. */
export function HeroTilt({ children }: { children: ReactNode }) {
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const sx = useSpring(px, { stiffness: 140, damping: 18 })
  const sy = useSpring(py, { stiffness: 140, damping: 18 })
  const rotateY = useTransform(sx, [-0.5, 0.5], [-5, 5])
  const rotateX = useTransform(sy, [-0.5, 0.5], [4, -4])

  function onMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    px.set((e.clientX - r.left) / r.width - 0.5)
    py.set((e.clientY - r.top) / r.height - 0.5)
  }

  return (
    <div
      className="hero__stage"
      onPointerMove={onMove}
      onPointerLeave={() => {
        px.set(0)
        py.set(0)
      }}
    >
      <motion.div
        className="hero__tilt"
        style={{ rotateX, rotateY, transformPerspective: 1100 }}
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 120, damping: 20, delay: 0.15 }}
      >
        {children}
      </motion.div>
    </div>
  )
}

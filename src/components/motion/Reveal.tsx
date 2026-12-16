'use client'
import { motion, type Variants } from 'motion/react'
import type { ReactNode } from 'react'

/* Scroll-triggered entrances. Elements rise a little and settle with a soft spring the first time they
   enter the viewport. Under "reduce motion" the site-wide <MotionConfig reducedMotion="user"> keeps the
   fade but drops the movement. Only opacity and transform animate. */

const spring = { type: 'spring', stiffness: 220, damping: 24, mass: 0.9 } as const

const item: Variants = {
  hidden: { opacity: 0, y: 22, scale: 0.97 },
  shown: { opacity: 1, y: 0, scale: 1, transition: spring },
}

const group: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } },
}

const viewport = { once: true, amount: 0.25, margin: '0px 0px -8% 0px' } as const

type Tag = 'div' | 'section' | 'ul' | 'ol' | 'li' | 'header' | 'h2' | 'p'

/** One element that pops in on scroll. */
export function Reveal({ children, className, as = 'div', delay = 0 }: { children: ReactNode; className?: string; as?: Tag; delay?: number }) {
  const M = motion[as]
  return (
    <M
      className={className}
      variants={item}
      initial="hidden"
      whileInView="shown"
      viewport={viewport}
      transition={{ ...spring, delay }}
    >
      {children}
    </M>
  )
}

/** A container whose <RevealItem> children pop in one after another. */
export function RevealGroup({ children, className, as = 'div' }: { children: ReactNode; className?: string; as?: Tag }) {
  const M = motion[as]
  return (
    <M className={className} variants={group} initial="hidden" whileInView="shown" viewport={viewport}>
      {children}
    </M>
  )
}

export function RevealItem({ children, className, as = 'div' }: { children: ReactNode; className?: string; as?: Tag }) {
  const M = motion[as]
  return (
    <M className={className} variants={item}>
      {children}
    </M>
  )
}

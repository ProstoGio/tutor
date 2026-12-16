'use client'
import { useRef, type ComponentProps, type PointerEvent } from 'react'

/** A card with a soft spotlight that follows the pointer. The position is written to CSS variables
 *  (no React re-render per move); the glow itself is CSS. Touch devices simply don't get the glow. */
export function GlowCard({ className, children, ...rest }: ComponentProps<'div'>) {
  const ref = useRef<HTMLDivElement>(null)
  const frame = useRef(0)

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse') return
    const el = ref.current
    if (!el) return
    const { clientX, clientY } = e
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${clientX - r.left}px`)
      el.style.setProperty('--my', `${clientY - r.top}px`)
    })
  }

  return (
    <div ref={ref} className={['glow-card', className].filter(Boolean).join(' ')} onPointerMove={onPointerMove} {...rest}>
      {children}
    </div>
  )
}

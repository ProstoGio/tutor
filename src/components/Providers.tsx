'use client'
import { MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import { ToastProvider } from './ui/Toast'

/** App-wide client providers. reducedMotion="user": when the device asks for reduced motion,
 *  Motion keeps opacity changes but skips movement everywhere. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>{children}</ToastProvider>
    </MotionConfig>
  )
}

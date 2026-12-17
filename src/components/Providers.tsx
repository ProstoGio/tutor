'use client'
import { MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import type { Lang, Names } from '@/lib/i18n'
import { LangProvider } from './LangProvider'
import { ToastProvider } from './ui/Toast'

/** App-wide client providers. reducedMotion="user": when the device asks for reduced motion,
 *  Motion keeps opacity changes but skips movement everywhere. */
export function Providers({ children, lang, names }: { children: ReactNode; lang: Lang; names?: Names }) {
  return (
    <MotionConfig reducedMotion="user">
      <LangProvider lang={lang} names={names}>
        <ToastProvider>{children}</ToastProvider>
      </LangProvider>
    </MotionConfig>
  )
}

import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { ToastProvider } from '@/components/ui/Toast'
import { georgian, plex, stix } from './fonts'
import './globals.css'
import '@/components/ui/ui.css'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'Tutor — physics quizzes and progress', template: '%s · Tutor' },
  description:
    'Tutor is where a physics tutor publishes quizzes and students take them, get marked instantly and track their progress through the school year.',
  applicationName: 'Tutor',
}

export const viewport: Viewport = {
  themeColor: '#f5f7fa',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${plex.variable} ${stix.variable} ${georgian.variable}`}>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  )
}

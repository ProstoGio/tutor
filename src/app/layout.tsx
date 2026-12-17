import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Providers } from '@/components/Providers'
import { getPrefs } from '@/lib/server/prefs'
import { georgian, georgianSerif, plex, stix } from './fonts'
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
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f7fa' },
    { media: '(prefers-color-scheme: dark)', color: '#0e131b' },
  ],
  width: 'device-width',
  initialScale: 1,
}

/* Before first paint: with no saved theme, follow the device's setting. Tiny and synchronous on
   purpose, so a dark-mode visitor never sees a white flash. */
const themeScript = `(function(){try{var d=document.documentElement;if(!d.dataset.theme){d.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}}catch(e){}})()`

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { lang, theme } = await getPrefs()
  return (
    <html
      lang={lang}
      data-theme={theme ?? undefined}
      className={`${plex.variable} ${stix.variable} ${georgian.variable} ${georgianSerif.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a href="#main" className="skip-link">
          {lang === "ka" ? "მთავარ შინაარსზე გადასვლა" : "Skip to content"}
        </a>
        <Providers lang={lang}>{children}</Providers>
      </body>
    </html>
  )
}

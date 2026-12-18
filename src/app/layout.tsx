import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Providers } from '@/components/Providers'
import { getNames, getPrefs } from '@/lib/server/prefs'
import { georgian, georgianSerif, plex, stix } from './fonts'
import './globals.css'
import '@/components/ui/ui.css'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'Tutor — ფიზიკის ქვიზები და პროგრესი', template: '%s · Tutor' },
  description: 'Tutor-ზე ფიზიკის რეპეტიტორი ქვიზებს აქვეყნებს, მოსწავლეები კი მათ წერენ, მაშინვე იგებენ შედეგს და სასწავლო წლის განმავლობაში პროგრესს ადევნებენ თვალს.',
  applicationName: 'Tutor',
}

export const viewport: Viewport = {
  themeColor: '#f5f7fa',
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { lang, theme } = await getPrefs()
  const names = await getNames()
  return (
    <html
      lang={lang}
      // Light unless the visitor picked dark with the header switch (saved in a cookie, read on the server).
      data-theme={theme ?? 'light'}
      className={`${plex.variable} ${stix.variable} ${georgian.variable} ${georgianSerif.variable}`}
      suppressHydrationWarning
    >
      <body>
        <a href="#main" className="skip-link">
          მთავარ შინაარსზე გადასვლა
        </a>
        <Providers lang={lang} names={names}>
          {children}
        </Providers>
      </body>
    </html>
  )
}

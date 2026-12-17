import type { ReactNode } from 'react'
import { AppHeader } from '@/components/app/AppHeader'
import { getT } from '@/lib/server/prefs'
import { studentPage } from '@/lib/server/session'

/* Every student page shares the glass header. The guard runs here and again in each page
   (React cache makes the second call free), so no page can forget it. */
export default async function StudentLayout({ children }: { children: ReactNode }) {
  const { profile } = await studentPage()
  const t = await getT()
  return (
    <>
      <AppHeader home="/app" items={[
          { href: '/app', label: 'Profile' },
          { href: '/app/quizzes', label: 'Quizzes' },
        ]} person={`${profile.name} ${profile.surname}`} t={t} />
      {children}
    </>
  )
}

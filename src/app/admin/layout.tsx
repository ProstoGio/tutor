import type { ReactNode } from 'react'
import { NewQuizButton } from '@/components/admin/NewQuizButton'
import { AppHeader } from '@/components/app/AppHeader'
import { getT } from '@/lib/server/prefs'
import { adminPage } from '@/lib/server/session'
import '@/components/admin/admin.css'
import '@/components/admin/quiz-editor.css'

/* Every admin page shares the glass header; the guard also runs in each page (cached per request). */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await adminPage()
  const t = await getT()
  return (
    <>
      <AppHeader
        home="/admin"
        avatar={false}
        person={t('Tutor')}
        t={t}
        items={[
          { href: '/admin', label: 'Overview' },
          { href: '/admin/quizzes', label: 'Quizzes' },
          { href: '/admin/topics', label: 'Topics' },
          { href: '/admin/marking', label: 'Marking' },
          { href: '/admin/students', label: 'Students' },
          { href: '/admin/settings', label: 'Settings' },
        ]}
      />
      {children}
      <NewQuizButton />
    </>
  )
}

import type { ReactNode } from 'react'
import { AppHeader } from '@/components/app/AppHeader'
import { adminPage } from '@/lib/server/session'
import '@/components/admin/admin.css'

/* Every admin page shares the glass header; the guard also runs in each page (cached per request). */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await adminPage()
  return (
    <>
      <AppHeader
        home="/admin"
        avatar={false}
        person="Tutor"
        items={[
          { href: '/admin', label: 'Overview' },
          { href: '/admin/students', label: 'Students' },
          { href: '/admin/settings', label: 'Settings' },
        ]}
      />
      {children}
    </>
  )
}

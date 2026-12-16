import type { Metadata } from 'next'
import { CalendarSettingsForm } from '@/components/admin/CalendarSettingsForm'
import { Reveal } from '@/components/motion/Reveal'
import { currentSchoolYear, tbilisiDay } from '@/lib/school-year'
import { readCalendarSettings } from '@/lib/server/profile'
import { adminPage } from '@/lib/server/session'
import '@/components/profile/profile.css'

export const metadata: Metadata = { title: 'Settings' }

export default async function SettingsPage() {
  await adminPage()
  const settings = await readCalendarSettings()
  const now = new Date()
  return (
    <main id="main" className="app-main">
      <div className="container admin">
        <Reveal className="admin__head">
          <h1 className="admin__title">Settings</h1>
          <p className="admin__lede">Changes apply to every student’s calendar and are recorded in the audit log.</p>
        </Reveal>
        <CalendarSettingsForm initial={settings} yearId={currentSchoolYear(now)} today={tbilisiDay(now)} />
      </div>
    </main>
  )
}

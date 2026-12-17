import { getT, titled } from '@/lib/server/prefs'
import { AdminsManager } from '@/components/admin/AdminsManager'
import { CalendarSettingsForm } from '@/components/admin/CalendarSettingsForm'
import { Reveal } from '@/components/motion/Reveal'
import { currentSchoolYear, tbilisiDay } from '@/lib/school-year'
import { readCalendarSettings } from '@/lib/server/profile'
import { adminPage } from '@/lib/server/session'
import { listAdmins } from '@/lib/server/student-admin'
import '@/components/profile/profile.css'

export const generateMetadata = () => titled('Settings')

export default async function SettingsPage() {
  const session = await adminPage()
  const t = await getT()
  const [settings, admins] = await Promise.all([readCalendarSettings(), listAdmins()])
  const now = new Date()
  return (
    <main id="main" className="app-main">
      <div className="container admin">
        <Reveal className="admin__head">
          <h1 className="admin__title">{t('Settings')}</h1>
          <p className="admin__lede">{t('Changes apply to every student’s calendar and are recorded in the audit log.')}</p>
        </Reveal>
        <CalendarSettingsForm initial={settings} yearId={currentSchoolYear(now)} today={tbilisiDay(now)} />
        <AdminsManager admins={admins} canManage={session.isMainAdmin} selfEmail={session.email.toLowerCase()} />
      </div>
    </main>
  )
}

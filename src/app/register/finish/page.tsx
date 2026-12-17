import { getT, titled } from '@/lib/server/prefs'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { RegisterForm } from '@/components/auth/RegisterForm'
import { getSession, hasStudentProfile } from '@/lib/server/session'

export const generateMetadata = () => titled('Finish registration')

/* Reached only when someone is signed in but their student profile was never saved. */
export default async function FinishRegistrationPage() {
  await connection()
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.isAdmin) redirect('/admin')
  if (await hasStudentProfile(session.uid)) redirect('/app')
  const t = await getT()
  return (
    <AuthLayout title="Finish your registration" intro={t('Your account ({email}) exists, but your profile wasn’t saved. Add your details to continue.', { email: session.email })}>
      <RegisterForm mode="finish" />
    </AuthLayout>
  )
}

import { titled } from '@/lib/server/prefs'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { RegisterForm } from '@/components/auth/RegisterForm'
import { getSession } from '@/lib/server/session'

export const generateMetadata = () => titled('Create a student account')

export default async function RegisterPage() {
  await connection()
  const session = await getSession()
  if (session) redirect(session.isAdmin ? '/admin' : '/app')
  return (
    <AuthLayout title="Create a student account" intro="You’ll see the quizzes for the grade you choose. Your tutor can correct it later if needed.">
      <RegisterForm />
    </AuthLayout>
  )
}

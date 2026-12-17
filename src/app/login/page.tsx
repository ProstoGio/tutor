import { titled } from '@/lib/server/prefs'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { LoginForm } from '@/components/auth/LoginForm'
import { getSession } from '@/lib/server/session'

export const generateMetadata = () => titled('Sign in')

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await connection()
  const session = await getSession()
  if (session) redirect(session.isAdmin ? '/admin' : '/app')
  const params = await searchParams
  const notice = params.verified
    ? 'Your email is verified. Sign in to continue.'
    : params.reset
      ? 'Your password was changed. Sign in with the new one.'
      : undefined
  return (
    <AuthLayout title="Sign in" intro="Welcome back. Your quizzes and progress are where you left them.">
      <LoginForm notice={notice} />
    </AuthLayout>
  )
}

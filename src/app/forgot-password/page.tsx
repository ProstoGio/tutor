import { titled } from '@/lib/server/prefs'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm'

export const generateMetadata = () => titled('Reset password')

export default function ForgotPasswordPage() {
  return (
    <AuthLayout title="Reset your password" intro="Enter your email and we’ll send a link to choose a new password.">
      <ForgotPasswordForm />
    </AuthLayout>
  )
}

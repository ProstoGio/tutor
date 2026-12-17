import { titled } from '@/lib/server/prefs'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Alert } from '@/components/ui/State'

export const generateMetadata = () => titled('Setup needed')

/* Shown when the server has no Firebase credentials (e.g. a Preview deployment without production secrets). */
export default function SetupPage() {
  return (
    <AuthLayout title="Setup needed" intro="This copy of Tutor isn’t connected to a database.">
      <div className="auth__form">
        <Alert tone="info">
          Set <code>FIREBASE_SERVICE_ACCOUNT</code>, the <code>NEXT_PUBLIC_FIREBASE_*</code> values and <code>ADMIN_EMAIL</code>, then
          redeploy. See the README, section “Environment”.
        </Alert>
      </div>
    </AuthLayout>
  )
}

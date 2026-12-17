'use client'
import { useT } from '@/components/LangProvider'
import { signInWithEmailAndPassword, signOut } from 'firebase/auth'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { authErrorMessage, clientAuth } from '@/lib/client/firebase'
import { Button } from '../ui/Button'
import { PasswordField, TextField } from '../ui/Field'
import { Alert } from '../ui/State'

const sessionErrors: Record<string, string> = {
  'admin-unverified': 'This admin address isn’t verified yet. Run npm run setup-admin, then try again.',
  'admin-removed': 'This admin account’s access was removed. Another admin can give it back by adding this email again.',
  'not-configured': 'Tutor isn’t connected to its database yet. The site owner needs to finish setup.',
  stale: 'Your sign-in took too long. Try again.',
}

export function LoginForm({ notice }: { notice?: string }) {
  const t = useT()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    if (!email || !password) {
      setError('Enter your email and password.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const auth = await clientAuth()
      const cred = await signInWithEmailAndPassword(auth, email, password)
      const idToken = await cred.user.getIdToken()
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      })
      const body = (await res.json().catch(() => ({}))) as { next?: string; error?: string }
      // The browser copy of the sign-in is no longer needed: the server session cookie takes over.
      await signOut(auth)
      if (!res.ok || !body.next) {
        setError(sessionErrors[body.error ?? ''] ?? 'Sign-in didn’t work. Try again in a moment.')
        setBusy(false)
        return
      }
      router.replace(body.next)
      router.refresh()
    } catch (err) {
      setError(authErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <form className="auth__form" onSubmit={onSubmit} noValidate>
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && (
        <Alert tone="error" live>
          {error}
        </Alert>
      )}
      <TextField label="Email" name="email" type="email" autoComplete="username" spellCheck={false} autoCapitalize="none" required />
      <PasswordField label="Password" name="password" autoComplete="current-password" required />
      <Button type="submit" variant="primary" size="lg" block loading={busy} loadingText="Signing in…">
        Sign in
      </Button>
      <div className="auth__links">
        <Link href="/forgot-password">{t('Forgot password?')}</Link>
        <span>
          {t('New here?')} <Link href="/register">{t('Create an account')}</Link>
        </span>
      </div>
    </form>
  )
}

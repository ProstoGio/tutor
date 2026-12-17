'use client'
import { useT } from '@/components/LangProvider'
import { sendPasswordResetEmail } from 'firebase/auth'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { clientAuth } from '@/lib/client/firebase'
import { Button } from '../ui/Button'
import { TextField } from '../ui/Field'
import { Alert } from '../ui/State'

export function ForgotPasswordForm() {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim()
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter the email address you signed up with.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin
      await sendPasswordResetEmail(await clientAuth(), email, { url: `${siteUrl}/login?reset=1` })
      setSentTo(email)
    } catch (err) {
      const code = (err as { code?: string }).code
      // Don't reveal whether an account exists: "user not found" looks the same as success.
      if (code === 'auth/user-not-found') setSentTo(email)
      else if (code === 'auth/too-many-requests') setError('Too many requests. Wait a few minutes and try again.')
      else setError('The reset email couldn’t be sent. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  if (sentTo) {
    return (
      <div className="auth__form">
        <Alert tone="success" live>
          {t('If an account exists for {email}, a link to choose a new password is on its way. Check your spam folder if it doesn’t arrive within a few minutes.', { email: sentTo })}
        </Alert>
        <Link href="/login">{t('Back to sign in')}</Link>
      </div>
    )
  }

  return (
    <form className="auth__form" onSubmit={onSubmit} noValidate>
      {error && (
        <Alert tone="error" live>
          {error}
        </Alert>
      )}
      <TextField label="Email" name="email" type="email" autoComplete="email" spellCheck={false} autoCapitalize="none" required />
      <Button type="submit" variant="primary" size="lg" block loading={busy} loadingText="Sending…">
        Send reset link
      </Button>
      <div className="auth__links">
        <Link href="/login">{t('Back to sign in')}</Link>
      </div>
    </form>
  )
}

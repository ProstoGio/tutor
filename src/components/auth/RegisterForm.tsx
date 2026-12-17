'use client'
import { useT } from '@/components/LangProvider'
import { createUserWithEmailAndPassword, sendEmailVerification, signOut } from 'firebase/auth'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { authErrorMessage, clientAuth } from '@/lib/client/firebase'
import { profileFieldsSchema, registerFormSchema } from '@/lib/schema'
import { GRADES } from '@/lib/school-year'
import { Button } from '../ui/Button'
import { PasswordField, SelectField, TextField } from '../ui/Field'
import { Alert } from '../ui/State'

type Errors = Partial<Record<'email' | 'name' | 'surname' | 'grade' | 'password' | 'dateOfBirth' | 'phone', string>>

const gradeOptions = GRADES.map((g) => ({ value: g, label: `Grade ${g}` }))

function readForm(form: HTMLFormElement) {
  const f = new FormData(form)
  return {
    email: String(f.get('email') ?? ''),
    name: String(f.get('name') ?? ''),
    surname: String(f.get('surname') ?? ''),
    grade: Number(f.get('grade') || 0),
    password: String(f.get('password') ?? ''),
    dateOfBirth: String(f.get('dateOfBirth') ?? ''),
    phone: String(f.get('phone') ?? ''),
  }
}

const registerErrors: Record<string, string> = {
  reserved: 'This email address can’t be used for a student account.',
  'not-configured': 'Tutor isn’t connected to its database yet. The site owner needs to finish setup.',
  failed: 'Your account couldn’t be saved, so nothing was created. Try again in a moment.',
}

/** Student self-registration. Every account created here is a student; roles are decided on the server. */
export function RegisterForm({ mode = 'new' }: { mode?: 'new' | 'finish' }) {
  const t = useT()
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const finishing = mode === 'finish'

  function focusFirstError(errs: Errors) {
    const first = Object.keys(errs)[0]
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = readForm(e.currentTarget)
    const parsed = finishing ? profileFieldsSchema.safeParse(values) : registerFormSchema.safeParse(values)
    if (!parsed.success) {
      const errs: Errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Errors
        if (key && !errs[key]) errs[key] = issue.message
      }
      setErrors(errs)
      focusFirstError(errs)
      return
    }
    setErrors({})
    setFormError(null)
    setBusy(true)

    const profile = {
      name: values.name,
      surname: values.surname,
      grade: values.grade,
      dateOfBirth: values.dateOfBirth,
      phone: values.phone,
    }

    try {
      if (finishing) {
        const res = await fetch('/api/auth/finish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile }),
        })
        const body = (await res.json().catch(() => ({}))) as { next?: string; error?: string; field?: keyof Errors; message?: string }
        if (!res.ok || !body.next) {
          if (body.field && body.message) setErrors({ [body.field]: body.message })
          else setFormError(body.error === 'signed-out' ? 'Your session ended. Sign in again to finish.' : registerErrors.failed)
          setBusy(false)
          return
        }
        router.replace(body.next)
        router.refresh()
        return
      }

      const auth = await clientAuth()
      const cred = await createUserWithEmailAndPassword(auth, values.email.trim(), values.password)
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin
      // Best effort: a failed verification email must not block registration (it can be resent later).
      await sendEmailVerification(cred.user, { url: `${siteUrl}/login?verified=1` }).catch(() => {})
      const idToken = await cred.user.getIdToken()
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, profile, newAccount: true }),
      })
      const body = (await res.json().catch(() => ({}))) as { next?: string; error?: string; field?: keyof Errors; message?: string }
      await signOut(auth)
      if (!res.ok || !body.next) {
        if (body.field && body.message) setErrors({ [body.field]: body.message })
        setFormError(registerErrors[body.error ?? ''] ?? registerErrors.failed)
        setBusy(false)
        return
      }
      router.replace(body.next)
      router.refresh()
    } catch (err) {
      const code = (err as { code?: string }).code
      if (code === 'auth/email-already-in-use') {
        setErrors({ email: authErrorMessage(err) })
        focusFirstError({ email: 'x' })
      } else if (code === 'auth/invalid-email') {
        setErrors({ email: 'Enter a valid email address' })
      } else if (code === 'auth/weak-password') {
        setErrors({ password: authErrorMessage(err) })
      } else {
        setFormError(authErrorMessage(err))
      }
      setBusy(false)
    }
  }

  return (
    <form ref={formRef} className="auth__form" onSubmit={onSubmit} noValidate>
      {formError && (
        <Alert tone="error" live>
          {formError}
        </Alert>
      )}
      {!finishing && (
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          autoCapitalize="none"
          placeholder="name@example.com"
          error={errors.email}
          required
        />
      )}
      <div className="auth__row">
        <TextField label="Name" name="name" autoComplete="given-name" error={errors.name} required />
        <TextField label="Surname" name="surname" autoComplete="family-name" error={errors.surname} required />
      </div>
      <div className="auth__row">
        <SelectField label="Current grade" name="grade" options={gradeOptions} placeholder="Choose…" defaultValue="" error={errors.grade} required />
        <TextField label="Date of birth" name="dateOfBirth" type="date" autoComplete="bday" error={errors.dateOfBirth} required />
      </div>
      <TextField
        label="Phone number"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="+995 555 12 34 56"
        hint="Only your tutor can see your phone number and date of birth."
        error={errors.phone}
        required
      />
      {!finishing && (
        <PasswordField
          label="Password"
          name="password"
          autoComplete="new-password"
          hint="At least 8 characters, with a letter and a number."
          error={errors.password}
          required
        />
      )}
      <Button type="submit" variant="primary" size="lg" block loading={busy} loadingText={finishing ? 'Saving…' : 'Creating account…'}>
        {finishing ? 'Save and continue' : 'Create account'}
      </Button>
      {!finishing && (
        <div className="auth__links">
          <span>
            {t('Already have an account?')} <Link href="/login">{t('Sign in')}</Link>
          </span>
        </div>
      )}
    </form>
  )
}

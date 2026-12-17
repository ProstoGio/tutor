'use client'
import { useT } from '@/components/LangProvider'
import { GraduationCap, ShieldCheck, UserPlus, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { grantAdminAction, revokeAdminAction } from '@/app/admin/students/actions'
import type { AdminRow } from '@/lib/server/student-admin'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/Dialog'
import { useToast } from '../ui/Toast'

type Exit = 'student' | 'remove'

/** Who can open the admin panel. Every admin can add admins and remove any admin but themself.
 *  Added admins can also be made students; the main admin (from the server settings) can only lose
 *  access, and adding its email again gives the access back. */
export function AdminsManager({ admins, selfEmail }: { admins: AdminRow[]; selfEmail: string }) {
  const t = useT()
  const toast = useToast()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<{ admin: AdminRow; exit: Exit } | null>(null)
  const [removing, setRemoving] = useState(false)

  async function add(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await grantAdminAction(email)
    setBusy(false)
    if (!res.ok) return setError(res.error)
    setEmail('')
    toast(
      res.data.created
        ? t('{email} is an admin. They set a password with “Forgot password” on the sign-in page.', { email: res.data.email })
        : t('{email} is an admin. They get the admin panel next time they sign in.', { email: res.data.email }),
    )
    router.refresh()
  }

  async function revoke() {
    if (!confirm) return
    const { admin, exit } = confirm
    setRemoving(true)
    const res = await revokeAdminAction(admin.main ? 'main' : admin.uid, exit)
    setRemoving(false)
    setConfirm(null)
    if (!res.ok) return toast(res.error, 'error')
    toast(
      exit === 'student'
        ? t('{email} is no longer an admin. Next time they sign in, they add their details and continue as a student.', { email: admin.email })
        : t('{email} was removed.', { email: admin.email }),
    )
    router.refresh()
  }

  return (
    <section className="tools-card glow-card admins" aria-labelledby="admins-title">
      <div className="tools-card__head">
        <h2 className="tools-card__title" id="admins-title">
          <ShieldCheck size={18} aria-hidden="true" /> {t('Admins')}
        </h2>
        <p className="tools-card__lede">
          {t('Admins can do everything you can: edit quizzes, see every student and mark answers.')}
        </p>
      </div>

      <ul className="admins__list">
        {admins.map((a) => (
          <li key={a.uid ?? 'main'} className="admins__row">
            <span className="person__text">
              <span className="person__name">{a.email}</span>
              <span className="person__meta">{a.main ? t('Main admin') : t('Added by {who}', { who: a.grantedBy || t('an admin') })}</span>
            </span>
            {a.email === selfEmail && <span className="badge">{t('You')}</span>}
            {a.main && a.email !== selfEmail && (
              <span className="admins__actions">
                <Button variant="ghost" size="sm" icon={<X size={15} aria-hidden="true" />} onClick={() => setConfirm({ admin: a, exit: 'remove' })}>
                  Remove
                </Button>
              </span>
            )}
            {!a.main && a.uid && a.email !== selfEmail && (
              <span className="admins__actions">
                <Button variant="ghost" size="sm" icon={<GraduationCap size={15} aria-hidden="true" />} onClick={() => setConfirm({ admin: a, exit: 'student' })}>
                  Make student
                </Button>
                <Button variant="ghost" size="sm" icon={<X size={15} aria-hidden="true" />} onClick={() => setConfirm({ admin: a, exit: 'remove' })}>
                  Remove
                </Button>
              </span>
            )}
          </li>
        ))}
      </ul>

      <form className="admins__add" onSubmit={add} noValidate>
        <label className="notes-field admins__email">
          <span className="notes-field__label">{t('Add an admin by email')}</span>
          <input
            className="input"
            type="email"
            autoComplete="off"
            spellCheck={false}
            placeholder="name@example.com"
            value={email}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'admins-error' : 'admins-hint'}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error ? (
            <span className="tools-card__error" id="admins-error" role="alert">
              {t(error)}
            </span>
          ) : (
            <span className="notes-field__hint" id="admins-hint">
              {t('Use an email that isn’t a student account. Without an account yet, they set a password with “Forgot password”.')}
            </span>
          )}
        </label>
        <Button type="submit" variant="primary" icon={<UserPlus size={16} aria-hidden="true" />} loading={busy} loadingText="Adding…" disabled={!email.trim()}>
          Add admin
        </Button>
      </form>

      <ConfirmDialog
        open={confirm !== null}
        title={
          confirm?.exit === 'student'
            ? t('Make {email} a student?', { email: confirm.admin.email })
            : t('Remove {email}?', { email: confirm?.admin.email ?? '' })
        }
        confirmLabel={confirm?.exit === 'student' ? 'Make student' : 'Remove'}
        danger={confirm?.exit === 'remove'}
        busy={removing}
        onConfirm={revoke}
        onCancel={() => setConfirm(null)}
      >
        {confirm?.admin.main
          ? t('They lose access to the admin panel right away and are signed out. Their sign-in account stays: adding {email} as an admin again gives the access back.', { email: confirm.admin.email })
          : confirm?.exit === 'student'
          ? t('They lose access to the admin panel right away and are signed out. Next time they sign in with the same email, they add their name, grade and phone and use Tutor as a student.')
          : t('They lose access to the admin panel right away and their sign-in account is deleted. They can’t sign in until someone adds them again.')}
      </ConfirmDialog>
    </section>
  )
}

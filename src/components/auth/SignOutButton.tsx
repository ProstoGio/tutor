'use client'
import { useT } from '@/components/LangProvider'
import { LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '../ui/Button'
import { useToast } from '../ui/Toast'

/** `compact` is the header version: smaller, and icon-only on narrow screens. */
export function SignOutButton({ everywhere = false, label, compact = false }: { everywhere?: boolean; label?: string; compact?: boolean }) {
  const t = useT()
  const router = useRouter()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  return (
    <Button
      variant="ghost"
      size={compact ? 'sm' : 'md'}
      className={compact ? 'signout--compact' : undefined}
      icon={<LogOut size={18} aria-hidden="true" />}
      loading={busy}
      loadingText={t('Signing out…')}
      onClick={async () => {
        setBusy(true)
        const res = await fetch(`/api/auth/session${everywhere ? '?everywhere=1' : ''}`, { method: 'DELETE' }).catch(() => null)
        if (!res?.ok) {
          toast('Sign-out didn’t reach the server. Check your connection and try again.', 'error')
          setBusy(false)
          return
        }
        router.replace('/')
        router.refresh()
      }}
    >
      <span className="signout__label">{label ?? (everywhere ? t('Sign out on all devices') : t('Sign out'))}</span>
    </Button>
  )
}

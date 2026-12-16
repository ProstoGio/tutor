'use client'
import { LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '../ui/Button'
import { useToast } from '../ui/Toast'

export function SignOutButton({ everywhere = false, label }: { everywhere?: boolean; label?: string }) {
  const router = useRouter()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  return (
    <Button
      variant="ghost"
      icon={<LogOut size={18} aria-hidden="true" />}
      loading={busy}
      loadingText="Signing out…"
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
      {label ?? (everywhere ? 'Sign out on all devices' : 'Sign out')}
    </Button>
  )
}

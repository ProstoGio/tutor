'use client'
import { useT } from '@/components/LangProvider'
import { ArrowRight } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { startAttemptAction } from '@/app/app/quizzes/[quizId]/actions'
import { Button } from '../ui/Button'
import { Alert } from '../ui/State'

/** Starts the timer on the server, then opens the quiz. Starting only ever happens on this click,
 *  never by opening a link (links can be prefetched). Pressing it twice opens the same attempt. */
export function StartButton({ quizId, label }: { quizId: string; label?: string }) {
  const t = useT()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function start() {
    setBusy(true)
    setError(null)
    const res = await startAttemptAction(quizId)
    if (!res.ok) {
      setError(res.error)
      setBusy(false)
      if (res.signedOut) router.push('/login')
      return
    }
    // Navigating to the page we're already on doesn't reload it; refresh does.
    const href = `/app/quizzes/${quizId}`
    if (window.location.pathname === href) router.refresh()
    else router.push(href)
  }

  return (
    <div className="start">
      {error && <Alert tone="error" live>{t(error)}</Alert>}
      <Button variant="primary" size="lg" block onClick={start} loading={busy} loadingText="Starting">
        {label ?? t('Start quiz')}
        <ArrowRight size={18} aria-hidden="true" className="btn__arrow" />
      </Button>
    </div>
  )
}

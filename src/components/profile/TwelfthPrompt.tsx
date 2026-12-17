'use client'
import { useT } from '@/components/LangProvider'
import { GraduationCap, Hourglass } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { answerTwelfthAction } from '@/app/app/actions'
import { Button } from '../ui/Button'
import { useToast } from '../ui/Toast'

/** Shown to an 11th grader after 1 September: 12th grade is optional, so they say whether they
 *  continue. "Yes" becomes a request the tutor confirms; until then they stay in 11th grade. */
export function TwelfthPrompt({ state }: { state: 'ask' | 'pending' }) {
  const t = useT()
  const toast = useToast()
  const router = useRouter()
  const [busy, setBusy] = useState<'continue' | 'stop' | null>(null)

  async function answer(a: 'continue' | 'stop') {
    setBusy(a)
    const res = await answerTwelfthAction(a)
    setBusy(null)
    if (!res.ok) return toast(res.error, 'error')
    toast(res.data === 'pending' ? t('Sent. Your tutor confirms your move to 12th grade.') : t('Saved. You stay in 11th grade.'))
    router.refresh()
  }

  if (state === 'pending') {
    return (
      <section className="twelfth twelfth--pending" aria-live="polite">
        <Hourglass size={20} aria-hidden="true" className="twelfth__icon" />
        <div>
          <h2 className="twelfth__title">{t('Waiting for your tutor')}</h2>
          <p className="twelfth__text">{t('You said you’re continuing into 12th grade. Once your tutor confirms, you get 12th-grade quizzes.')}</p>
        </div>
      </section>
    )
  }

  return (
    <section className="twelfth" aria-labelledby="twelfth-title">
      <GraduationCap size={22} aria-hidden="true" className="twelfth__icon" />
      <div className="twelfth__body">
        <h2 className="twelfth__title" id="twelfth-title">
          {t('Are you continuing into 12th grade?')}
        </h2>
        <p className="twelfth__text">{t('A new school year has started. 12th grade is optional, so tell your tutor whether you’re continuing. Until then you stay in 11th grade.')}</p>
        <div className="twelfth__actions">
          <Button variant="primary" onClick={() => answer('continue')} loading={busy === 'continue'} disabled={busy !== null} loadingText="Sending…">
            Yes, I’m continuing
          </Button>
          <Button onClick={() => answer('stop')} loading={busy === 'stop'} disabled={busy !== null} loadingText="Saving…">
            No, I’m not
          </Button>
        </div>
      </div>
    </section>
  )
}

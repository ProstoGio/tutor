'use client'
import { useT } from '@/components/LangProvider'
import { Check, GraduationCap, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { decideTwelfthAction } from '@/app/admin/students/actions'
import { Button } from '../ui/Button'
import { useToast } from '../ui/Toast'

function useDecide() {
  const t = useT()
  const toast = useToast()
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  async function decide(uid: string, name: string, approve: boolean) {
    setBusy(`${uid}:${approve}`)
    const res = await decideTwelfthAction(uid, approve)
    setBusy(null)
    if (!res.ok) return toast(res.error, 'error')
    toast(approve ? t('{name} is now in 12th grade.', { name }) : t('{name} stays in 11th grade.', { name }))
    router.refresh()
  }
  return { busy, decide }
}

function Buttons({ uid, name, busy, decide }: { uid: string; name: string } & ReturnType<typeof useDecide>) {
  return (
    <span className="twelfth-admin__actions">
      <Button variant="primary" size="sm" icon={<Check size={15} aria-hidden="true" />} onClick={() => decide(uid, name, true)} loading={busy === `${uid}:true`} disabled={busy !== null}>
        Move to 12th grade
      </Button>
      <Button size="sm" icon={<X size={15} aria-hidden="true" />} onClick={() => decide(uid, name, false)} loading={busy === `${uid}:false`} disabled={busy !== null}>
        Not continuing
      </Button>
    </span>
  )
}

/** The overview's notification area: students who said they continue into 12th grade. */
export function GradeRequests({ requests }: { requests: { uid: string; name: string; surname: string }[] }) {
  const t = useT()
  const d = useDecide()
  return (
    <section className="admin-card twelfth-admin" aria-labelledby="requests-title">
      <h2 className="admin-card__title" id="requests-title">
        <GraduationCap size={18} aria-hidden="true" /> {t('Requests')}
      </h2>
      <p className="twelfth-admin__lede">{t('These students say they’re continuing into 12th grade. They stay in 11th grade until you confirm.')}</p>
      <ul className="twelfth-admin__list">
        {requests.map((r) => {
          const name = `${r.name} ${r.surname}`.trim()
          return (
            <li key={r.uid} className="twelfth-admin__row">
              <Link href={`/admin/students/${r.uid}`} className="twelfth-admin__name" title={name}>
                {name}
              </Link>
              <Buttons uid={r.uid} name={name} {...d} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** On a student's page while they're deciding on 12th grade. */
export function TwelfthDecision({ uid, name, requested }: { uid: string; name: string; requested: boolean }) {
  const t = useT()
  const d = useDecide()
  return (
    <section className="admin-card twelfth-admin" aria-labelledby="twelfth-decision-title">
      <h2 className="admin-card__title" id="twelfth-decision-title">
        <GraduationCap size={18} aria-hidden="true" /> {t('12th grade')}
      </h2>
      <p className="twelfth-admin__lede">
        {requested
          ? t('{name} says they’re continuing into 12th grade. Confirm to move them up.', { name })
          : t('{name} hasn’t answered yet whether they’re continuing into 12th grade. You can decide for them.', { name })}
      </p>
      <Buttons uid={uid} name={name} {...d} />
    </section>
  )
}

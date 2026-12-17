import { titled } from '@/lib/server/prefs'
import { notFound } from 'next/navigation'
import { AttemptMarking } from '@/components/admin/AttemptMarking'
import { readAttemptForMarking } from '@/lib/server/admin-attempts'
import { adminPage } from '@/lib/server/session'

export const generateMetadata = () => titled('Attempt')

/* One finished attempt, for the tutor: answers with keys and marking notes, marking, reopening. */
export default async function AttemptPage({
  params,
  searchParams,
}: {
  params: Promise<{ attemptId: string }>
  searchParams: Promise<{ from?: string | string[] }>
}) {
  await adminPage()
  const [{ attemptId }, { from }] = await Promise.all([params, searchParams])
  const view = await readAttemptForMarking(attemptId)
  if (!view) notFound()
  const back =
    from === 'marking'
      ? { href: '/admin/marking', label: 'Marking' }
      : { href: `/admin/students/${view.student.uid}`, label: `${view.student.name} ${view.student.surname}` }
  return <AttemptMarking key={attemptId} {...view} back={back} />
}

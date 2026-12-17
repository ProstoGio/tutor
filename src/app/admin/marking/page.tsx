import { getPrefs, getT, titled } from '@/lib/server/prefs'
import { plural } from '@/lib/activity'
import { BookOpenCheck } from 'lucide-react'
import { AttemptList } from '@/components/admin/AttemptList'
import { EmptyState } from '@/components/ui/State'
import { listMarkingQueue } from '@/lib/server/admin-attempts'
import { adminPage } from '@/lib/server/session'

export const generateMetadata = () => titled('Marking')

/* Written answers waiting for the tutor, oldest first. */
export default async function MarkingPage() {
  await adminPage()
  const t = await getT()
  const { lang } = await getPrefs()
  const rows = await listMarkingQueue()
  const answers = rows.reduce((n, r) => n + r.pending, 0)
  return (
    <main id="main" className="app-main">
      <div className="container admin">
        <header className="admin__head">
          <h1 className="admin__title">{t('Marking')}</h1>
          <p className="admin__lede">
            {rows.length
              ? t('{answers} in {quizzes}, oldest first', { answers: plural(answers, 'written answer', 'written answers', lang), quizzes: plural(rows.length, 'quiz', 'quizzes', lang) })
              : t('Written answers appear here when students submit them.')}
          </p>
        </header>
        {rows.length ? (
          <AttemptList rows={rows} from="marking" showStudent />
        ) : (
          <EmptyState icon={<BookOpenCheck size={22} aria-hidden="true" />} title="Nothing to mark">
            Every written answer has been marked.
          </EmptyState>
        )}
      </div>
    </main>
  )
}

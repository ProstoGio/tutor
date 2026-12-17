import type { Metadata } from 'next'
import { BookOpenCheck } from 'lucide-react'
import { AttemptList } from '@/components/admin/AttemptList'
import { EmptyState } from '@/components/ui/State'
import { listMarkingQueue } from '@/lib/server/admin-attempts'
import { adminPage } from '@/lib/server/session'

export const metadata: Metadata = { title: 'Marking' }

/* Written answers waiting for the tutor, oldest first. */
export default async function MarkingPage() {
  await adminPage()
  const rows = await listMarkingQueue()
  const answers = rows.reduce((n, r) => n + r.pending, 0)
  return (
    <main id="main" className="app-main">
      <div className="container admin">
        <header className="admin__head">
          <h1 className="admin__title">Marking</h1>
          <p className="admin__lede">
            {rows.length
              ? `${answers} written ${answers === 1 ? 'answer' : 'answers'} in ${rows.length} ${rows.length === 1 ? 'quiz' : 'quizzes'}, oldest first`
              : 'Written answers appear here when students submit them.'}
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

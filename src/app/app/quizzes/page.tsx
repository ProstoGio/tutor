import { getT, titled } from '@/lib/server/prefs'
import { Quizset } from '@/components/quizzes/Quizset'
import { Alert } from '@/components/ui/State'
import { parseFilters } from '@/lib/quizzes'
import { readQuizset } from '@/lib/server/quizzes'
import { studentPage } from '@/lib/server/session'
import '@/components/quizzes/quizzes.css'

export const generateMetadata = () => titled('Quizzes')

/* The quizset. The server loads only the student's own grade (see readQuizset); filters are
   applied in the browser and mirrored in the URL. */
export default async function QuizzesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { session, profile } = await studentPage()
  const [{ quizzes, topics, orders }, params, t] = await Promise.all([readQuizset(session.uid, profile.grade), searchParams, getT()])
  return (
    <main id="main" className="app-main">
      <div className="container">
        {profile.status === 'graduated' && (
          <div className="quizset__notice">
            <Alert tone="info">{t('You no longer attend, so new quizzes are closed. Your past results stay on your profile.')}</Alert>
          </div>
        )}
        <Quizset grade={profile.grade} quizzes={quizzes} topics={topics} orders={orders} initialFilters={parseFilters(params, topics)} serverNow={new Date().toISOString()} />
      </div>
    </main>
  )
}

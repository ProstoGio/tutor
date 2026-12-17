import { titled } from '@/lib/server/prefs'
import { Quizset } from '@/components/quizzes/Quizset'
import { parseFilters } from '@/lib/quizzes'
import { readQuizset } from '@/lib/server/quizzes'
import { studentPage } from '@/lib/server/session'
import '@/components/quizzes/quizzes.css'

export const generateMetadata = () => titled('Quizzes')

/* The quizset. The server loads only the student's own grade (see readQuizset); filters are
   applied in the browser and mirrored in the URL. */
export default async function QuizzesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { session, profile } = await studentPage()
  const [{ quizzes, topics }, params] = await Promise.all([readQuizset(session.uid, profile.grade), searchParams])
  return (
    <main id="main" className="app-main">
      <div className="container">
        <Quizset grade={profile.grade} quizzes={quizzes} topics={topics} initialFilters={parseFilters(params, topics)} serverNow={new Date().toISOString()} />
      </div>
    </main>
  )
}

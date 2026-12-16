import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { ButtonLink } from '@/components/ui/Button'
import { quizTitle } from '@/lib/quizzes'
import { readQuizForGrade } from '@/lib/server/quizzes'
import { studentPage } from '@/lib/server/session'
import '@/components/quizzes/quizzes.css'

export const metadata: Metadata = { title: 'Quiz' }

/* Entry point for taking a quiz. Grade is checked on the server: a quiz of another grade, a draft
   or an unknown id is a 404 even if the link is typed by hand.
   TEMPORARY: the timed quiz interface (attempt, autosave, submit, results) is the next phase. */
export default async function QuizPage({ params }: { params: Promise<{ quizId: string }> }) {
  const { profile } = await studentPage()
  const { quizId } = await params
  const quiz = await readQuizForGrade(quizId, profile.grade)
  if (!quiz) notFound()
  return (
    <main id="main" className="app-main">
      <div className="container" style={{ maxWidth: '40rem' }}>
        <h1 className="qs__title">{quizTitle(quiz.number)}</h1>
        <p className="qs__lede" style={{ margin: 'var(--s-3) 0 var(--s-5)' }}>
          Taking quizzes opens in the next update. Nothing has started and no timer is running.
        </p>
        <ButtonLink href="/app/quizzes" icon={<ArrowLeft size={18} aria-hidden="true" />}>
          Back to quizzes
        </ButtonLink>
      </div>
    </main>
  )
}

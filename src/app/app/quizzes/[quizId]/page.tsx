import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AttemptReview } from '@/components/attempt/AttemptReview'
import { QuizAttempt } from '@/components/attempt/QuizAttempt'
import { QuizStart } from '@/components/attempt/QuizStart'
import { readQuizPage } from '@/lib/server/attempts'
import { studentPage } from '@/lib/server/session'

export const metadata: Metadata = { title: 'Quiz' }

/* One page per quiz, in whichever state the student's attempt is: ready to start, running, or
   finished (results + review). Everything is decided on the server from the session's uid and grade:
   another grade's quiz, a draft or an unknown id is a 404 even if the link is typed by hand. */
export default async function QuizPage({
  params,
  searchParams,
}: {
  params: Promise<{ quizId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { session, profile } = await studentPage()
  const [{ quizId }, sp] = await Promise.all([params, searchParams])
  const state = await readQuizPage(session.uid, profile.grade, quizId)

  switch (state.kind) {
    case 'unavailable':
      notFound()
    case 'start':
      return <QuizStart quiz={state.quiz} />
    case 'live':
      return <QuizAttempt key={state.attempt.attemptId} attempt={state.attempt} />
    case 'review':
      return <AttemptReview key={state.review.attemptId} review={state.review} justFinished={sp.done === '1'} />
  }
}

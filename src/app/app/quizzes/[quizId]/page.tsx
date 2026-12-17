import { titled } from '@/lib/server/prefs'
import { notFound } from 'next/navigation'
import { AttemptResults } from '@/components/attempt/AttemptReview'
import { QuizAttempt } from '@/components/attempt/QuizAttempt'
import { QuizStart } from '@/components/attempt/QuizStart'
import { readOwnAttempt, readQuizPage } from '@/lib/server/attempts'
import { studentPage } from '@/lib/server/session'

export const generateMetadata = () => titled('Quiz')

/* One page per quiz, in whichever state the student's attempt is: ready to start, running, or
   finished (score and counts only: which answers were right is for the tutor). Everything is decided on the server from the session's uid and grade:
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

  // A specific past attempt, opened from the profile's activity list.
  if (typeof sp.attempt === 'string') {
    const result = await readOwnAttempt(session.uid, quizId, sp.attempt)
    if (!result) notFound()
    return <AttemptResults key={result.attemptId} result={result} justFinished={false} back={{ href: '/app', label: 'Profile' }} />
  }

  const state = await readQuizPage(session.uid, profile.grade, quizId)

  switch (state.kind) {
    case 'unavailable':
      notFound()
    case 'start':
      return <QuizStart quiz={state.quiz} />
    case 'live':
      return <QuizAttempt key={state.attempt.attemptId} attempt={state.attempt} />
    case 'result':
      return <AttemptResults key={state.result.attemptId} result={state.result} justFinished={sp.done === '1'} />
  }
}

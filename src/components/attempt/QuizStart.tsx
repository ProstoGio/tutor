import { ArrowLeft, Clock, ListChecks, Sigma } from 'lucide-react'
import type { QuizHeader } from '@/lib/attempts'
import { quizTitle } from '@/lib/quizzes'
import { ButtonLink } from '../ui/Button'
import { StartButton } from './StartButton'
import './attempt.css'

/** Shown when a quiz link is opened before starting. Opening the page never starts the timer. */
export function QuizStart({ quiz }: { quiz: QuizHeader }) {
  return (
    <main id="main" className="app-main">
      <div className="container qstart">
        <ButtonLink href="/app/quizzes" variant="ghost" size="sm" icon={<ArrowLeft size={16} aria-hidden="true" />} className="qr__back">
          All quizzes
        </ButtonLink>
        <section className="qstart__card panel" aria-labelledby="qstart-title">
          <h1 id="qstart-title" className="qr__title">
            {quizTitle(quiz.number)}
          </h1>
          <p className="qr__topic">
            {quiz.topicName}
            {quiz.subtopicNames.length > 0 && <span> · {quiz.subtopicNames.join(', ')}</span>}
          </p>
          <dl className="qstart__facts">
            <div>
              <dt>
                <Clock size={16} aria-hidden="true" /> Duration
              </dt>
              <dd className="num">{quiz.durationMin} min</dd>
            </div>
            <div>
              <dt>
                <ListChecks size={16} aria-hidden="true" /> Questions
              </dt>
              <dd className="num">{quiz.questionCount}</dd>
            </div>
            <div>
              <dt>
                <Sigma size={16} aria-hidden="true" /> Points
              </dt>
              <dd className="num">{quiz.totalPoints}</dd>
            </div>
          </dl>
          <p className="qstart__note">
            The {quiz.durationMin}-minute timer starts when you press Start and keeps running if you leave the page. Answers save as you go, and
            you can submit early.
          </p>
          <StartButton quizId={quiz.id} />
        </section>
      </div>
    </main>
  )
}

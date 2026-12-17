'use client'
import { useLang, useT } from '@/components/LangProvider'
import { ArrowLeft, Clock, ListChecks, Sigma } from 'lucide-react'
import type { QuizHeader } from '@/lib/attempts'
import { quizTitle } from '@/lib/quizzes'
import { ButtonLink } from '../ui/Button'
import { StartButton } from './StartButton'
import './attempt.css'

/** Shown when a quiz link is opened before starting. Opening the page never starts the timer. */
export function QuizStart({ quiz }: { quiz: QuizHeader }) {
  const t = useT()
  const lang = useLang()
  return (
    <main id="main" className="app-main">
      <div className="container qstart">
        <ButtonLink href="/app/quizzes" variant="ghost" size="sm" icon={<ArrowLeft size={16} aria-hidden="true" />} className="qr__back">
          {t('All quizzes')}
        </ButtonLink>
        <section className="qstart__card panel" aria-labelledby="qstart-title">
          <h1 id="qstart-title" className="qr__title">
            {quizTitle(quiz.number, lang)}
          </h1>
          <p className="qr__topic">
            {t(quiz.topicName)}
            {quiz.subtopicNames.length > 0 && <span> · {quiz.subtopicNames.map((n) => t(n)).join(', ')}</span>}
          </p>
          <dl className="qstart__facts">
            <div>
              <dt>
                <Clock size={16} aria-hidden="true" /> {t('Duration')}
              </dt>
              <dd className="num">{t('{n} min', { n: quiz.durationMin })}</dd>
            </div>
            <div>
              <dt>
                <ListChecks size={16} aria-hidden="true" /> {t('Questions')}
              </dt>
              <dd className="num">{quiz.questionCount}</dd>
            </div>
            <div>
              <dt>
                <Sigma size={16} aria-hidden="true" /> {t('Points')}
              </dt>
              <dd className="num">{quiz.totalPoints}</dd>
            </div>
          </dl>
          <p className="qstart__note">
            {t('The {n}-minute timer starts when you press Start and keeps running if you leave the page. Answers save as you go, and you can submit early.', { n: quiz.durationMin })}
          </p>
          <StartButton quizId={quiz.id} />
        </section>
      </div>
    </main>
  )
}

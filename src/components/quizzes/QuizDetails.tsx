'use client'
import { useLang, useT } from '@/components/LangProvider'
import { ArrowRight, CircleCheck, Clock, ListChecks, Sigma } from 'lucide-react'
import { quizTitle, type QuizListItem } from '@/lib/quizzes'
import { ButtonLink } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { StartButton } from '../attempt/StartButton'
import { Countdown } from './Countdown'

/** The compact details window opened from a quiz row, with the one big action. */
export function QuizDetails({ quiz, serverNow, onClose }: { quiz: QuizListItem | null; serverNow: string; onClose: () => void }) {
  const t = useT()
  const lang = useLang()
  return (
    <Dialog
      open={quiz !== null}
      onClose={onClose}
      title={quiz ? quizTitle(quiz.number, lang) : ''}
      footer={
        quiz && (
          <div className="qd__actions">
            {quiz.state === 'completed' ? (
              <ButtonLink href={`/app/quizzes/${quiz.id}`} variant="primary" size="lg" block>
                {t('Review answers')}
              </ButtonLink>
            ) : quiz.state === 'in-progress' ? (
              <ButtonLink href={`/app/quizzes/${quiz.id}`} variant="primary" size="lg" block className="qd__start">
                {t('Continue quiz')}
                <ArrowRight size={18} aria-hidden="true" className="btn__arrow" />
              </ButtonLink>
            ) : (
              <StartButton quizId={quiz.id} />
            )}
          </div>
        )
      }
    >
      {quiz && (
        <div className="qd">
          <p className={`qd__state qd__state--${quiz.state}`}>
            {quiz.state === 'completed' && (
              <>
                <CircleCheck size={16} aria-hidden="true" /> {quiz.scorePct !== null ? t('Completed, scored {pct}%', { pct: Math.round(quiz.scorePct) }) : t('Completed')}
                {quiz.scorePct === null && ', awaiting review'}
              </>
            )}
            {quiz.state === 'in-progress' && quiz.deadline && (
              <>
                <span className="qd__pulse" aria-hidden="true" /> {t('In progress')}, <Countdown deadline={quiz.deadline} serverNow={serverNow} />
              </>
            )}
            {quiz.state === 'not-started' && t('Not started')}
          </p>

          <dl className="qd__facts">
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

          <div className="qd__topic">
            <p className="qd__label">{t('Main topic')}</p>
            <p className="qd__topic-name">{t(quiz.topicName)}</p>
            <p className="qd__label">{t('Subtopics')}</p>
            <ul className="chips">
              {quiz.subtopicNames.map((s) => (
                <li key={s} className="chip">
                  {t(s)}
                </li>
              ))}
            </ul>
          </div>

          <p className="qd__note">
            {quiz.state === 'completed'
              ? t('This quiz is locked. You can review your answers; your tutor can reopen it for another attempt.')
              : quiz.state === 'in-progress'
                ? t('Your timer kept running while you were away. Your saved answers are waiting.')
                : t('The {n}-minute timer starts when you press Start and keeps running if you leave the page. Answers save as you go.', { n: quiz.durationMin })}
          </p>
        </div>
      )}
    </Dialog>
  )
}

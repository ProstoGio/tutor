import { Check, Clock } from 'lucide-react'
import { StudentAvatar } from '../brand'

/* Static previews of the real product surfaces for the landing page. They show example data and are
   labelled as examples; they are not records from the database. */

const level = (i: number): 0 | 1 | 2 | 3 => {
  const h = (i * 29 + ((i * i) % 13)) % 19
  if (i % 7 >= 5) return h > 15 ? 1 : 0
  if (h < 6) return 0
  if (h < 11) return 1
  if (h < 16) return 2
  return 3
}

export function CalendarPreview() {
  const weeks = 26
  return (
    <figure className="preview preview--calendar" aria-label="Example activity calendar">
      <div className="preview__bar">
        <span>Activity</span>
        <span className="badge">2026–2027</span>
      </div>
      <div className="mini-cal" aria-hidden="true">
        {Array.from({ length: weeks }, (_, w) => (
          <div key={w} className={w === 17 ? 'mini-cal__week mini-cal__week--break' : 'mini-cal__week'}>
            {Array.from({ length: 7 }, (_, d) => {
              const i = w * 7 + d
              return <span key={d} className={`mini-cal__day act-${level(i)}`} />
            })}
          </div>
        ))}
      </div>
      <figcaption className="preview__caption">Each square is a day. The gap marks the start of semester two.</figcaption>
    </figure>
  )
}

export function StatsPreview() {
  return (
    <figure className="preview preview--stats" aria-label="Example statistics panel">
      <div className="preview__bar">
        <span className="preview__who">
          <StudentAvatar size={28} /> Nino K.
        </span>
        <span className="badge">Grade 10
        </span>
      </div>
      <div className="stats-mini">
        <div className="ring" style={{ ['--p' as string]: 78 }}>
          <span className="num">78%</span>
          <small>average</small>
        </div>
        <dl className="stats-mini__list">
          <div>
            <dt>Quizzes completed</dt>
            <dd className="num">24</dd>
          </div>
          <div>
            <dt>Correct answers</dt>
            <dd className="num">187</dd>
          </div>
          <div>
            <dt>Best score</dt>
            <dd className="num">100%</dd>
          </div>
          <div>
            <dt>Time solving</dt>
            <dd className="num">9 h 40 m</dd>
          </div>
        </dl>
      </div>
    </figure>
  )
}

export function QuizPreview() {
  return (
    <figure className="preview preview--quiz" aria-label="Example quiz question">
      <div className="preview__bar">
        <span>
          Quiz N12 <span className="preview__muted">Question 3 of 8</span>
        </span>
        <span className="timer-chip num">
          <Clock size={14} aria-hidden="true" /> 14:32
        </span>
      </div>
      <p className="preview__q serif">
        A ball is thrown horizontally at 12 m/s from a 20 m cliff. How long does it take to reach the ground? (g = 9.8 m/s²)
      </p>
      <ul className="preview__opts">
        <li>1.4 s</li>
        <li className="is-picked">
          <Check size={14} aria-hidden="true" /> 2.0 s
        </li>
        <li>2.9 s</li>
        <li>4.1 s</li>
      </ul>
      <div className="preview__progress" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className={i < 2 ? 'done' : i === 2 ? 'current' : ''} />
        ))}
      </div>
    </figure>
  )
}

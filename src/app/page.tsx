import { BookOpenCheck, CalendarDays, ChartNoAxesColumn, Filter, History, ListChecks, Lock, NotebookPen, RotateCcw, Ruler, SunMedium } from 'lucide-react'
import Link from 'next/link'
import { Logo } from '@/components/brand'
import { HeroPlot } from '@/components/landing/HeroPlot'
import { CalendarPreview, QuizPreview, StatsPreview } from '@/components/landing/Previews'
import { ButtonLink } from '@/components/ui/Button'
import './landing.css'

const steps = [
  {
    title: 'Your tutor publishes a quiz',
    body: 'Each quiz belongs to a grade, a topic and its subtopics. You only ever see the quizzes for your grade.',
  },
  {
    title: 'You take it on your own time',
    body: 'There is no fixed start. Once you begin, the timer runs on the server, so closing the tab doesn’t cost you your place.',
  },
  {
    title: 'Your results go on the record',
    body: 'Answers are marked the moment you submit. Your score, statistics and activity calendar update together.',
  },
]

const studentFeatures = [
  { icon: CalendarDays, title: 'A calendar for the whole school year', body: 'Every day you practise turns green. Switch between school years to compare.' },
  { icon: ChartNoAxesColumn, title: 'Statistics that follow the year you pick', body: 'Average and best score, correct answers and time spent, worked out from your real attempts.' },
  { icon: Filter, title: 'Quizzes sorted by topic', body: 'Pick a topic, then as many subtopics as you like: kinematics, optics, capacitors…' },
  { icon: History, title: 'Every attempt kept for review', body: 'Open a finished quiz to see your answers next to the correct ones.' },
]

const tutorFeatures = [
  { icon: NotebookPen, title: 'Build a quiz like a form', body: 'Single and multiple choice, short answers and written explanations.' },
  { icon: Ruler, title: 'Numeric answers with tolerance', body: '9.8, 9,81 and 9.8 m/s² can all count as right. You decide how close is close enough.' },
  { icon: Lock, title: 'Private notes on each student', body: 'Schedules, start dates and notes that only you can see.' },
  { icon: RotateCcw, title: 'Resets that keep history', body: 'Let a student retake a quiz without losing their earlier attempt.' },
  { icon: SunMedium, title: 'School years handled for you', body: 'Grades move up on 1 September (Tbilisi time), and summer is greyed out on every calendar.' },
  { icon: ListChecks, title: 'Requests in one place', body: 'Students moving into 12th grade ask first; you confirm.' },
]

export default function LandingPage() {
  return (
    <>
      <header className="site-header">
        <div className="site-header__inner">
          <Logo />
          <nav aria-label="Main" className="site-nav">
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
          </nav>
          <div className="site-header__cta">
            <ButtonLink href="/login" variant="ghost">
              Sign in
            </ButtonLink>
            <ButtonLink href="/register" variant="primary">
              Create account
            </ButtonLink>
          </div>
        </div>
      </header>

      <main id="main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero__text">
            <h1 id="hero-title" className="hero__title">
              Physics practice that shows its work.
            </h1>
            <p className="hero__lede">
              Your tutor publishes quizzes for your grade. You solve them when it suits you, get marked the moment you submit, and watch a
              year of practice fill in, day by day.
            </p>
            <div className="hero__actions">
              <ButtonLink href="/register" variant="primary" size="lg">
                Create a student account
              </ButtonLink>
              <ButtonLink href="/login" size="lg">
                Sign in
              </ButtonLink>
            </div>
            <p className="hero__note">For students in grades 7–12 working with their physics tutor.</p>
          </div>
          <div className="hero__visual">
            <HeroPlot />
          </div>
        </section>

        <section id="how" className="section" aria-labelledby="how-title">
          <h2 id="how-title" className="section__title">
            How Tutor works
          </h2>
          <ol className="steps">
            {steps.map((s, i) => (
              <li key={s.title} className="step">
                <span className="step__n num" aria-hidden="true">
                  {i + 1}
                </span>
                <h3 className="step__title">{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="section section--sunk" aria-labelledby="preview-title">
          <div className="section__inner">
            <h2 id="preview-title" className="section__title">
              What you see after signing in
            </h2>
            <p className="section__lede">These are examples. Your own profile fills in from the quizzes you actually complete.</p>
            <div className="previews">
              <CalendarPreview />
              <StatsPreview />
              <QuizPreview />
            </div>
          </div>
        </section>

        <section id="features" className="section" aria-labelledby="features-title">
          <h2 id="features-title" className="section__title">
            Made for one tutor and their students
          </h2>
          <div className="feature-cols">
            <div>
              <h3 className="feature-cols__head">
                <BookOpenCheck size={20} aria-hidden="true" /> For students
              </h3>
              <ul className="features">
                {studentFeatures.map((f) => (
                  <li key={f.title} className="feature">
                    <f.icon size={20} aria-hidden="true" className="feature__icon" />
                    <div>
                      <h4>{f.title}</h4>
                      <p>{f.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="feature-cols__head">
                <NotebookPen size={20} aria-hidden="true" /> For your tutor
              </h3>
              <ul className="features">
                {tutorFeatures.map((f) => (
                  <li key={f.title} className="feature">
                    <f.icon size={20} aria-hidden="true" className="feature__icon" />
                    <div>
                      <h4>{f.title}</h4>
                      <p>{f.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="cta-band" aria-labelledby="cta-title">
          <h2 id="cta-title" className="cta-band__title">
            Ready for your first quiz?
          </h2>
          <p>Create your account with your grade, and the quizzes for it are waiting.</p>
          <ButtonLink href="/register" variant="primary" size="lg">
            Create a student account
          </ButtonLink>
        </section>
      </main>

      <footer className="site-footer">
        <div className="site-footer__inner">
          <Logo />
          <p>Physics quizzes and progress tracking for a tutor and their students.</p>
          <nav aria-label="Footer" className="site-footer__nav">
            <Link href="/login">Sign in</Link>
            <Link href="/register">Create account</Link>
            <Link href="/forgot-password">Reset password</Link>
          </nav>
        </div>
      </footer>
    </>
  )
}

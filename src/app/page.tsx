import { getT } from '@/lib/server/prefs'
import { Preferences } from '@/components/app/Preferences'
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { Logo } from '@/components/brand'
import { FeatureTabs } from '@/components/landing/FeatureTabs'
import { HeroFade, HeroHeadline, HeroTilt } from '@/components/landing/HeroIntro'
import { HeroPlot } from '@/components/landing/HeroPlot'
import { GlowCard } from '@/components/motion/GlowCard'
import { Reveal, RevealGroup, RevealItem } from '@/components/motion/Reveal'
import { ButtonLink } from '@/components/ui/Button'
import { getSession } from '@/lib/server/session'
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

/* Someone already signed in (the 7-day session cookie survives closing the browser) goes straight
   to their own page instead of seeing the signed-out landing page. Without a cookie this costs no
   network call: getSession returns null immediately. */
export default async function LandingPage() {
  await connection()
  const session = await getSession()
  if (session) redirect(session.isAdmin ? '/admin' : '/app')
  const t = await getT()

  return (
    <>
      <header className="site-header">
        <div className="container site-header__inner">
          <Logo />
          <nav aria-label={t('Main')} className="site-nav">
            <a href="#how">{t('How it works')}</a>
            <a href="#features">{t('Features')}</a>
          </nav>
          <div className="site-header__cta">
            <Preferences />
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
          <div className="hero__ambient" aria-hidden="true" />
          <div className="container hero__grid">
            <div className="hero__text">
              <HeroHeadline id="hero-title" lines={[t('Physics practice'), t('that shows its work.')]} />
              <HeroFade delay={0.32}>
                <p className="hero__lede">
                  {t('Your tutor publishes quizzes for your grade. You solve them when it suits you, get marked the moment you submit, and watch a year of practice fill in, day by day.')}
                </p>
              </HeroFade>
              <HeroFade delay={0.42} className="hero__actions">
                <ButtonLink href="/register" variant="primary" size="lg" icon={null}>
                  {t('Create a student account')} <ArrowRight size={18} aria-hidden="true" className="btn__arrow" />
                </ButtonLink>
                <ButtonLink href="/login" size="lg">
                  Sign in
                </ButtonLink>
              </HeroFade>
              <HeroFade delay={0.5}>
                <p className="hero__note">{t('For students in grades 7–12 working with their physics tutor.')}</p>
              </HeroFade>
            </div>
            <HeroTilt>
              <HeroPlot />
            </HeroTilt>
          </div>
        </section>

        <section id="how" className="section" aria-labelledby="how-title">
          <div className="container">
            <Reveal className="section-head">
              <h2 id="how-title" className="section-head__title">
                {t('How Tutor works')}
              </h2>
              <p className="section-head__lede">{t('Three steps, from a new quiz to progress you can see on your profile.')}</p>
            </Reveal>
            <RevealGroup as="ol" className="steps">
              {steps.map((s, i) => (
                <RevealItem as="li" key={s.title} className="steps__item">
                  <GlowCard className="step-card">
                    <span className="step-card__n num" aria-hidden="true">
                      {i + 1}
                    </span>
                    <h3 className="step-card__title">{t(s.title)}</h3>
                    <p className="step-card__body">{t(s.body)}</p>
                  </GlowCard>
                </RevealItem>
              ))}
            </RevealGroup>
          </div>
        </section>

        <section id="features" className="section section--tint" aria-labelledby="features-title">
          <div className="container">
            <Reveal className="section-head">
              <h2 id="features-title" className="section-head__title">
                {t('Made for one tutor and their students')}
              </h2>
              <p className="section-head__lede">{t('Everything a student needs to practise, and everything a tutor needs to keep track.')}</p>
            </Reveal>
            <Reveal>
              <FeatureTabs />
            </Reveal>
          </div>
        </section>

        <section className="section" aria-labelledby="cta-title">
          <div className="container">
            <Reveal className="cta-band">
              <div className="cta-band__glow" aria-hidden="true" />
              <h2 id="cta-title" className="cta-band__title">
                {t('Ready for your first quiz?')}
              </h2>
              <p className="cta-band__text">{t('Create your account with your grade, and the quizzes for it are waiting.')}</p>
              <div className="cta-band__actions">
                <ButtonLink href="/register" variant="primary" size="lg">
                  {t('Create a student account')} <ArrowRight size={18} aria-hidden="true" className="btn__arrow" />
                </ButtonLink>
                <ButtonLink href="/login" size="lg" className="btn--glass-dark">
                  Sign in
                </ButtonLink>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <div className="site-footer__brand">
            <Logo />
            <p>{t('Physics quizzes and progress tracking for a tutor and their students.')}</p>
          </div>
          <nav aria-label={t('Footer')} className="site-footer__nav">
            <Link href="/login">{t('Sign in')}</Link>
            <Link href="/register">{t('Create account')}</Link>
            <Link href="/forgot-password">{t('Reset password')}</Link>
          </nav>
        </div>
      </footer>
    </>
  )
}

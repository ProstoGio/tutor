'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Moon, Sun } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useSyncExternalStore, useTransition } from 'react'
import { LANG_COOKIE, THEME_COOKIE, type Lang, type Theme } from '@/lib/i18n'
import { useLang, useT } from '../LangProvider'

const YEAR = 60 * 60 * 24 * 365
const save = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/; max-age=${YEAR}; samesite=lax`
}

/** The language and light/dark switches in the header. Both are remembered in a cookie, so the
 *  server renders the next page in the chosen language and theme straight away. */
export function Preferences() {
  return (
    <div className="prefs">
      <LanguageSwitch />
      <ThemeSwitch />
    </div>
  )
}

function LanguageSwitch() {
  const lang = useLang()
  const t = useT()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [shown, setShown] = useState<Lang>(lang)

  function choose(next: Lang) {
    if (next === shown) return
    setShown(next)
    save(LANG_COOKIE, next)
    startTransition(() => router.refresh())
  }

  return (
    <div className="prefs__lang" role="group" aria-label={t('Language')} data-pending={pending || undefined}>
      {(['en', 'ka'] as const).map((l) => (
        <button key={l} type="button" className="prefs__lang-option" aria-pressed={shown === l} lang={l} onClick={() => choose(l)}>
          {shown === l && <motion.span layoutId="prefs-lang" className="prefs__lang-pill" transition={{ type: 'spring', stiffness: 460, damping: 34 }} aria-hidden="true" />}
          <span className="prefs__lang-label">{l === 'en' ? 'EN' : 'ქარ'}</span>
          <span className="sr-only">{l === 'en' ? 'English' : 'ქართული'}</span>
        </button>
      ))}
    </div>
  )
}

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}
const readTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

function ThemeSwitch() {
  const t = useT()
  // The theme lives on <html> (set by the server or the first-paint script), so read it from there.
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => null)

  function toggle() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    const root = document.documentElement
    root.classList.add('theme-switching')
    root.dataset.theme = next
    save(THEME_COOKIE, next)
    window.setTimeout(() => root.classList.remove('theme-switching'), 300)
  }

  const dark = theme === 'dark'
  return (
    <button
      type="button"
      className="prefs__theme"
      onClick={toggle}
      aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')}
      title={dark ? t('Switch to light mode') : t('Switch to dark mode')}
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={dark ? 'moon' : 'sun'}
          className="prefs__theme-icon"
          initial={{ opacity: 0, rotate: -60, scale: 0.6 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={{ opacity: 0, rotate: 60, scale: 0.6 }}
          transition={{ type: 'spring', stiffness: 420, damping: 26 }}
        >
          {theme === null ? null : dark ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
        </motion.span>
      </AnimatePresence>
    </button>
  )
}

'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Moon, Sun } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { THEME_COOKIE, type Theme } from '@/lib/i18n'
import { useT } from '../LangProvider'

const YEAR = 60 * 60 * 24 * 365
const save = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/; max-age=${YEAR}; samesite=lax`
}

/** The light/dark switch in the header, remembered in a cookie so the server renders the next page
 *  in the chosen theme straight away. The site is Georgian only, so there is no language switch. */
export function Preferences() {
  return (
    <div className="prefs">
      <ThemeSwitch />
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
  // The theme lives on <html> (set by the server from the saved choice), so read it from there.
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

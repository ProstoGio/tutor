import { ka } from './ka'

/* Interface text. The site is Georgian only; the English text in the code is just the lookup key:
   t('Save draft') finds the Georgian in ka.ts (and falls back to the key if one is ever missing). Only the website's
   own text is translated; quiz questions, answers and topic names are the tutor's and stay as written.
   {name} placeholders are filled from vars. */

export type Lang = 'en' | 'ka'
export const THEME_COOKIE = 'tutor_theme'
export type Theme = 'light' | 'dark'

export const isTheme = (v: unknown): v is Theme => v === 'light' || v === 'dark'

export type Vars = Record<string, string | number>
export type T = (text: string, vars?: Vars) => string

/** Georgian names the tutor gave topics and subtopics, keyed by their English names. */
export type Names = Record<string, string>

export function translate(lang: Lang, text: string, vars?: Vars, names?: Names): string {
  const out = lang === 'ka' ? (names?.[text] ?? ka[text] ?? text) : text
  return vars ? out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : out
}

export const makeT =
  (lang: Lang, names?: Names): T =>
  (text, vars) =>
    translate(lang, text, vars, names)

/** BCP 47 locale for Intl date formatting. */
export const locale = (lang: Lang) => (lang === 'ka' ? 'ka-GE' : 'en-GB')

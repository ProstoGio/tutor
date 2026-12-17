import { ka } from './ka'

/* Interface language. The English text is the key: t('Save draft') looks the Georgian up in ka.ts and
   falls back to the English, so an untranslated string never shows a raw key. Only the website's
   own text is translated; quiz questions, answers and topic names are the tutor's and stay as written.
   {name} placeholders are filled from vars. */

export type Lang = 'en' | 'ka'
export const LANGS: Lang[] = ['en', 'ka']
export const LANG_COOKIE = 'tutor_lang'
export const THEME_COOKIE = 'tutor_theme'
export type Theme = 'light' | 'dark'

export const isLang = (v: unknown): v is Lang => v === 'en' || v === 'ka'
export const isTheme = (v: unknown): v is Theme => v === 'light' || v === 'dark'

export type Vars = Record<string, string | number>
export type T = (text: string, vars?: Vars) => string

export function translate(lang: Lang, text: string, vars?: Vars): string {
  const out = lang === 'ka' ? (ka[text] ?? text) : text
  return vars ? out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : out
}

export const makeT =
  (lang: Lang): T =>
  (text, vars) =>
    translate(lang, text, vars)

/** BCP 47 locale for Intl date formatting. */
export const locale = (lang: Lang) => (lang === 'ka' ? 'ka-GE' : 'en-GB')

import 'server-only'
import { cookies } from 'next/headers'
import { cache } from 'react'
import { isLang, isTheme, LANG_COOKIE, makeT, THEME_COOKIE, type Lang, type Names, type T, type Theme } from '../i18n'
import { topicNamesKa } from './topic-names'

/** The visitor's saved language and theme (cookies set by the header switches). */
export const getPrefs = cache(async (): Promise<{ lang: Lang; theme: Theme | null }> => {
  const store = await cookies()
  const lang = store.get(LANG_COOKIE)?.value
  const theme = store.get(THEME_COOKIE)?.value
  return { lang: isLang(lang) ? lang : 'en', theme: isTheme(theme) ? theme : null }
})

/** Georgian topic names for this request (none needed in English). */
export const getNames = cache(async (): Promise<Names | undefined> => ((await getPrefs()).lang === 'ka' ? topicNamesKa() : undefined))

export async function getT(): Promise<T> {
  return makeT((await getPrefs()).lang, await getNames())
}

/** Page metadata with a translated tab title: `export const generateMetadata = () => titled('Quizzes')`. */
export async function titled(title: string): Promise<{ title: string }> {
  return { title: (await getT())(title) }
}

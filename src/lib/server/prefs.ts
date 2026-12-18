import 'server-only'
import { cookies } from 'next/headers'
import { cache } from 'react'
import { isTheme, makeT, THEME_COOKIE, type Lang, type Names, type T, type Theme } from '../i18n'
import { topicNamesKa } from './topic-names'

/** The visitor's saved theme (cookie set by the header switch). The language is always Georgian. */
export const getPrefs = cache(async (): Promise<{ lang: Lang; theme: Theme | null }> => {
  const store = await cookies()
  const theme = store.get(THEME_COOKIE)?.value
  // Georgian only: English was removed from the site.
  return { lang: 'ka', theme: isTheme(theme) ? theme : null }
})

/** Georgian topic names for this request. */
export const getNames = cache(async (): Promise<Names> => topicNamesKa())

export async function getT(): Promise<T> {
  return makeT((await getPrefs()).lang, await getNames())
}

/** Page metadata with a translated tab title: `export const generateMetadata = () => titled('Quizzes')`. */
export async function titled(title: string): Promise<{ title: string }> {
  return { title: (await getT())(title) }
}

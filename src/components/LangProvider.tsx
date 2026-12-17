'use client'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { makeT, type Lang, type Names, type T } from '@/lib/i18n'

const LangContext = createContext<{ lang: Lang; t: T }>({ lang: 'en', t: makeT('en') })

export function LangProvider({ lang, names, children }: { lang: Lang; names?: Names; children: ReactNode }) {
  const value = useMemo(() => ({ lang, t: makeT(lang, names) }), [lang, names])
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

/** The current language's translate function, for client components. */
export const useT = () => useContext(LangContext).t
export const useLang = () => useContext(LangContext).lang

/** Translates a plain English string where it is rendered, so server components can pass it through. */
export function Tx({ children }: { children: string }) {
  return <>{useT()(children)}</>
}

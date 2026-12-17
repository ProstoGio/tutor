import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { makeT, translate } from '@/lib/i18n'
import { ka } from '@/lib/i18n/ka'
import { plural } from '@/lib/activity'

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(tsx?|ts)$/.test(name) ? [path] : []
  })
}

describe('translate', () => {
  it('fills placeholders in both languages', () => {
    expect(translate('en', 'Grade {n}', { n: 9 })).toBe('Grade 9')
    expect(translate('ka', 'Grade {n}', { n: 9 })).toBe('9 კლასი')
  })

  it('falls back to English for text it does not know, such as tutor-made topic names', () => {
    expect(makeT('ka')('Rotational dynamics (my notes)')).toBe('Rotational dynamics (my notes)')
  })

  it('keeps Georgian nouns singular after a number', () => {
    expect(plural(3, 'quiz', 'quizzes', 'ka')).toBe('3 ქვიზი')
    expect(plural(3, 'quiz', 'quizzes', 'en')).toBe('3 quizzes')
  })
})

describe('Georgian dictionary', () => {
  it('has a translation for every literal t() string in the code', () => {
    const missing = new Set<string>()
    for (const file of sourceFiles(join(__dirname, '../../src'))) {
      const text = readFileSync(file, 'utf8')
      for (const m of text.matchAll(/(?<![\w.])(?:t|tr)\('((?:[^'\\]|\\.)+)'/g)) {
        const key = m[1].replace(/\\'/g, "'")
        if (!(key in ka)) missing.add(`${key}  (${file.split('/src/')[1]})`)
      }
    }
    expect([...missing]).toEqual([])
  })

  it('keeps every {placeholder} of the English text', () => {
    const broken = Object.entries(ka).filter(([en, kaText]) => {
      const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')
      return vars(en) !== vars(kaText)
    })
    expect(broken).toEqual([])
  })
})

describe('formatWhen', () => {
  it('writes Tbilisi time with our own month names in both languages', async () => {
    const { formatWhen, monthLong } = await import('@/lib/activity')
    // 10:05 UTC is 14:05 in Tbilisi (UTC+4, no daylight saving).
    expect(formatWhen('2026-06-15T10:05:00Z', 'en')).toBe('15 June 2026, 14:05')
    expect(formatWhen('2026-06-15T10:05:00Z', 'ka')).toBe('15 ივნისი 2026, 14:05')
    expect(formatWhen('2026-12-31T21:30:00Z', 'ka', { time: false, short: true })).toBe('1 იან 2027')
    expect(monthLong(5, 'ka')).toBe('მაისი')
  })
})

import 'server-only'
import { db } from './firebase'
import { logError } from './http'

/* Georgian names the tutor gave topics and subtopics (the `nameKa` field), keyed by the English name,
   so t(topicName) shows them like any other translation. Built-in names also translate through
   ka-topics.ts; a nameKa here wins over it.

   Read at most once a minute per server instance: topic names change rarely and every page in Georgian
   needs them. An edit clears this instance's copy at once; other instances catch up within a minute. */

const TTL_MS = 60_000
let cached: { at: number; names: Record<string, string> } | null = null

export function forgetTopicNames() {
  cached = null
}

export async function topicNamesKa(): Promise<Record<string, string>> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.names
  try {
    const [t, s] = await Promise.all([db().collection('topics').get(), db().collection('subtopics').get()])
    const names: Record<string, string> = {}
    for (const doc of [...t.docs, ...s.docs]) {
      const d = doc.data()
      if (typeof d.name === 'string' && typeof d.nameKa === 'string' && d.nameKa && d.nameKa !== d.name) names[d.name] = d.nameKa
    }
    cached = { at: Date.now(), names }
    return names
  } catch (error) {
    // Never break a page over names: fall back to the built-in translations.
    logError('topic names: read failed', error)
    return cached?.names ?? {}
  }
}

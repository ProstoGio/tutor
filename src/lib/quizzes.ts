/* The student quizset: Grade → Topic → Subtopic → Quiz. Pure types and filtering, shared by the
   server (which only ever loads the student's own grade) and the browser (which filters it). */

export type QuizState = 'not-started' | 'in-progress' | 'completed'

export interface QuizListItem {
  id: string
  /** The name the tutor gave it. */
  name: string
  /** When it was created (ISO): new quizzes show first until the tutor places them. */
  createdAt: string
  topicId: string
  topicName: string
  subtopicIds: string[]
  subtopicNames: string[]
  durationMin: number
  questionCount: number
  totalPoints: number
  state: QuizState
  /** In progress: when the server stops accepting answers (ISO). */
  deadline: string | null
  /** Completed: the latest attempt's score, null while answers await review. */
  scorePct: number | null
}

export interface TopicOption {
  id: string
  name: string
  subtopics: { id: string; name: string }[]
}

export type StateFilter = 'all' | QuizState

export interface QuizFilters {
  topicId: string | null
  /** Any of these (OR). Empty = every subtopic of the topic. */
  subtopicIds: string[]
  state: StateFilter
}

export const NO_FILTERS: QuizFilters = { topicId: null, subtopicIds: [], state: 'all' }

export const STATE_FILTERS: { value: StateFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'not-started', label: 'Not started' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
]

/** A quiz's name; quizzes made before names existed only had a number. */
export const quizTitle = (name: unknown, legacyNumber?: unknown): string =>
  (typeof name === 'string' && name.trim()) ||
  (typeof legacyNumber === 'number' && legacyNumber > 0 ? `ქვიზი N${legacyNumber}` : 'უსახელო ქვიზი')

/* ---------- the tutor's order ----------
   The admin drags quizzes into order separately for each filter (grade + topic + subtopics), stored
   in quizOrders/{hash of the key} as { grade, topicId, subtopicIds, ids }. */

export interface QuizOrder {
  grade: number | null
  topicId: string | null
  subtopicIds: string[]
  ids: string[]
}

export const orderKey = (grade: number | null, topicId: string | null, subtopicIds: string[]) =>
  `${grade ?? '*'}|${topicId ?? '*'}|${[...subtopicIds].sort().join(',')}`

/** The saved order for this filter; with none for one grade, the all-grades order for the same topics. */
export function findOrder(orders: QuizOrder[], grade: number | null, topicId: string | null, subtopicIds: string[]): string[] {
  const byKey = new Map(orders.map((o) => [orderKey(o.grade, o.topicId, o.subtopicIds), o.ids]))
  return byKey.get(orderKey(grade, topicId, subtopicIds)) ?? byKey.get(orderKey(null, topicId, subtopicIds)) ?? []
}

/** Placed quizzes in the saved order; quizzes not placed yet (new ones) on top, newest first. */
export function sortByOrder<T extends { id: string; createdAt: string }>(items: T[], ids: string[]): T[] {
  const at = new Map(ids.map((id, i) => [id, i]))
  return [...items].sort((a, b) => {
    const ia = at.get(a.id)
    const ib = at.get(b.id)
    if (ia === undefined && ib === undefined) return b.createdAt.localeCompare(a.createdAt)
    if (ia === undefined) return -1
    if (ib === undefined) return 1
    return ia - ib
  })
}

/** After dragging inside a narrower view (one status), puts the moved quizzes back into the full
 *  list for the filter: the shown quizzes keep their slots in it, in their new order. */
export function mergeOrder(fullIds: string[], shownIds: string[]): string[] {
  const shown = new Set(shownIds)
  let next = 0
  return fullIds.map((id) => (shown.has(id) ? shownIds[next++] : id))
}

export function filterQuizzes(quizzes: QuizListItem[], f: QuizFilters, orders: QuizOrder[] = [], grade: number | null = null): QuizListItem[] {
  const shown = quizzes
    .filter((q) => !f.topicId || q.topicId === f.topicId)
    .filter((q) => !f.subtopicIds.length || q.subtopicIds.some((s) => f.subtopicIds.includes(s)))
    .filter((q) => f.state === 'all' || q.state === f.state)
  return sortByOrder(shown, findOrder(orders, grade, f.topicId, f.subtopicIds))
}

/** Quiz counts per topic and per subtopic (ignoring the state filter, so counts don't jump around). */
export function countQuizzes(quizzes: QuizListItem[]) {
  const topics = new Map<string, number>()
  const subtopics = new Map<string, number>()
  for (const q of quizzes) {
    topics.set(q.topicId, (topics.get(q.topicId) ?? 0) + 1)
    for (const s of q.subtopicIds) subtopics.set(s, (subtopics.get(s) ?? 0) + 1)
  }
  return { topics, subtopics }
}

export function progress(quizzes: QuizListItem[]) {
  const done = quizzes.filter((q) => q.state === 'completed').length
  const active = quizzes.filter((q) => q.state === 'in-progress').length
  return { total: quizzes.length, done, active, open: quizzes.length - done - active }
}

/* ---------- URL <-> filters (?topic=optics&sub=optics--lenses,optics--mirrors&status=completed) ---------- */

export function parseFilters(params: Record<string, string | string[] | undefined>, topics: TopicOption[]): QuizFilters {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
  // Only ids that exist in this student's own topic list are accepted; anything else is ignored.
  const topic = topics.find((t) => t.id === one(params.topic)) ?? null
  const known = new Set(topic?.subtopics.map((s) => s.id))
  const subtopicIds = topic ? [...new Set(one(params.sub).split(',').filter((s) => known.has(s)))] : []
  const state = STATE_FILTERS.some((s) => s.value === one(params.status)) ? (one(params.status) as StateFilter) : 'all'
  return { topicId: topic?.id ?? null, subtopicIds, state }
}

export function filtersToQuery(f: QuizFilters): string {
  const p = new URLSearchParams()
  if (f.topicId) p.set('topic', f.topicId)
  if (f.topicId && f.subtopicIds.length) p.set('sub', f.subtopicIds.join(','))
  if (f.state !== 'all') p.set('status', f.state)
  const s = p.toString()
  return s ? `?${s}` : ''
}

/** "12:05" or "1:02:05" until the deadline; "0:00" once it has passed. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

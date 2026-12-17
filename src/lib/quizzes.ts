/* The student quizset: Grade → Topic → Subtopic → Quiz. Pure types and filtering, shared by the
   server (which only ever loads the student's own grade) and the browser (which filters it). */

export type QuizState = 'not-started' | 'in-progress' | 'completed'

export interface QuizListItem {
  id: string
  /** Shown as "Quiz N12". Unique across all grades, so a student may see gaps (N1, N5, N12…). */
  number: number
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

export const quizTitle = (n: number, lang: 'en' | 'ka' = 'en') => (lang === 'ka' ? `ქვიზი N${n}` : `Quiz N${n}`)

export function filterQuizzes(quizzes: QuizListItem[], f: QuizFilters): QuizListItem[] {
  return quizzes
    .filter((q) => !f.topicId || q.topicId === f.topicId)
    .filter((q) => !f.subtopicIds.length || q.subtopicIds.some((s) => f.subtopicIds.includes(s)))
    .filter((q) => f.state === 'all' || q.state === f.state)
    .sort((a, b) => a.number - b.number)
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

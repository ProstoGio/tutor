import 'server-only'
import { Timestamp } from 'firebase-admin/firestore'
import { finishExpired } from './attempts'
import { db } from './firebase'
import { quizTitle, type QuizListItem, type QuizOrder, type QuizState, type TopicOption } from '../quizzes'
import type { Grade } from '../school-year'

/* Student-side quiz reads. Grade visibility is enforced HERE, in the Firestore query: a student's
   page never receives a quiz of another grade, whatever the browser asks for.

   quizzes/{quizId}               { name, grade, topicId, subtopicIds[], durationMin, status,
                                    questionCount, totalPoints, topicName?, subtopicNames? }
   users/{uid}/quizStatus/{quizId} { state: "in_progress" | "completed", attemptId, deadline?, scorePct? }
   quizOrders/{hash}              { grade|null, topicId|null, subtopicIds[], ids[] }  the tutor's order per filter */

interface NamedDoc {
  id: string
  name: string
  grades: number[]
  order: number
  archived: boolean
  topicId?: string
}

function named(doc: FirebaseFirestore.QueryDocumentSnapshot): NamedDoc {
  const d = doc.data()
  return {
    id: doc.id,
    name: typeof d.name === 'string' ? d.name : doc.id,
    grades: Array.isArray(d.grades) ? d.grades : [],
    order: typeof d.order === 'number' ? d.order : 0,
    archived: d.archived === true,
    topicId: typeof d.topicId === 'string' ? d.topicId : undefined,
  }
}

const iso = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : typeof v === 'string' ? v : null)
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

export interface Quizset {
  quizzes: QuizListItem[]
  topics: TopicOption[]
  orders: QuizOrder[]
}

/** Every saved quiz order (one small document per filter the tutor has arranged). */
export async function readQuizOrders(): Promise<QuizOrder[]> {
  const snap = await db().collection('quizOrders').get()
  return snap.docs.map((doc) => {
    const d = doc.data()
    return {
      grade: typeof d.grade === 'number' ? d.grade : null,
      topicId: typeof d.topicId === 'string' ? d.topicId : null,
      subtopicIds: strings(d.subtopicIds),
      ids: strings(d.ids),
    }
  })
}

export async function readQuizset(uid: string, grade: Grade): Promise<Quizset> {
  const statusCol = db().collection(`users/${uid}/quizStatus`)
  const [quizSnap, firstStatus, topicSnap, subSnap, allOrders] = await Promise.all([
    db().collection('quizzes').where('grade', '==', grade).where('status', '==', 'published').get(),
    statusCol.get(),
    db().collection('topics').get(),
    db().collection('subtopics').get(),
    readQuizOrders(),
  ])

  // A quiz whose time ran out while the student was away is graded now, so it shows as completed.
  const running = firstStatus.docs.flatMap((d) => {
    const s = d.data()
    return s.state === 'in_progress' && typeof s.attemptId === 'string' && s.deadline instanceof Timestamp
      ? [{ quizId: d.id, attemptId: s.attemptId as string, deadline: s.deadline.toMillis() }]
      : []
  })
  const finished = running.length ? await finishExpired(uid, running) : []
  const statusSnap = finished.length ? await statusCol.get() : firstStatus

  const topics = new Map(topicSnap.docs.map((d) => [d.id, named(d)]))
  const subtopics = new Map(subSnap.docs.map((d) => [d.id, named(d)]))
  const status = new Map(statusSnap.docs.map((d) => [d.id, d.data()]))

  const quizzes: QuizListItem[] = quizSnap.docs.flatMap((doc) => {
    const q = doc.data()
    // Belt and braces: the query already filters, but never let another grade through.
    if (q.grade !== grade || q.status !== 'published') return []
    const subtopicIds = strings(q.subtopicIds)
    const storedSubNames = strings(q.subtopicNames)
    const s = status.get(doc.id)
    const state: QuizState = s?.state === 'completed' ? 'completed' : s?.state === 'in_progress' ? 'in-progress' : 'not-started'
    return [
      {
        id: doc.id,
        name: quizTitle(q.name, q.number),
        createdAt: iso(q.createdAt) ?? '',
        topicId: String(q.topicId ?? ''),
        topicName: topics.get(q.topicId)?.name ?? (typeof q.topicName === 'string' ? q.topicName : 'Topic'),
        subtopicIds,
        subtopicNames: subtopicIds.map((id, i) => subtopics.get(id)?.name ?? storedSubNames[i] ?? id),
        durationMin: typeof q.durationMin === 'number' ? q.durationMin : 0,
        questionCount: typeof q.questionCount === 'number' ? q.questionCount : 0,
        totalPoints: typeof q.totalPoints === 'number' ? q.totalPoints : 0,
        state,
        deadline: state === 'in-progress' ? iso(s?.deadline) : null,
        scorePct: state === 'completed' && typeof s?.scorePct === 'number' ? s.scorePct : null,
      },
    ]
  })

  // Filter options: the grade's topics (even with no quizzes yet), plus any topic a visible quiz uses.
  const usedTopics = new Set(quizzes.map((q) => q.topicId))
  const usedSubs = new Set(quizzes.flatMap((q) => q.subtopicIds))
  const options: TopicOption[] = [...topics.values()]
    .filter((t) => usedTopics.has(t.id) || (!t.archived && t.grades.includes(grade)))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
    .map((t) => ({
      id: t.id,
      name: t.name,
      subtopics: [...subtopics.values()]
        .filter((s) => s.topicId === t.id && (usedSubs.has(s.id) || (!s.archived && s.grades.includes(grade))))
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
        .map((s) => ({ id: s.id, name: s.name })),
    }))

  // Only this grade's orders, and only the ids of quizzes this student can see.
  const visible = new Set(quizzes.map((q) => q.id))
  const orders = allOrders
    .filter((o) => o.grade === null || o.grade === grade)
    .map((o) => ({ ...o, ids: o.ids.filter((id) => visible.has(id)) }))

  return { quizzes, topics: options, orders }
}

/** One quiz, only if it is published and of this grade. Used by the start/attempt route. */
export async function readQuizForGrade(quizId: string, grade: Grade): Promise<FirebaseFirestore.DocumentData | null> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(quizId)) return null
  const snap = await db().doc(`quizzes/${quizId}`).get()
  const q = snap.data()
  return q && q.grade === grade && q.status === 'published' ? q : null
}

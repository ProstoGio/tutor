import 'server-only'
import { createHash } from 'node:crypto'
import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { db } from './firebase'
import { draftImageIds, missingImages, pruneQuizImages, quizImageIds } from './images'
import { logError } from './http'
import {
  emptyQuiz,
  fingerprint,
  fromQuestions,
  isBlank,
  toPublishable,
  type EditorQuiz,
  type PublishIssue,
} from '../quiz-editor'
import type { Grade } from '../school-year'
import { orderKey, quizTitle, type QuizOrder } from '../quizzes'

/* Quiz storage (admin side). Callers must have passed requireAdmin() first.

   quizzes/{id}                 summary students may be shown (no answers):
                                { name, status: draft|published|archived, currentVersion,
                                  grade, topicId, subtopicIds, topicName, subtopicNames, durationMin,
                                  questionCount, totalPoints,            ← from the PUBLISHED version
                                  draft: { name, grade, topicId, questionCount, updatedAt }, ← admin list only
                                  unpublishedChanges, lastFingerprint, attemptCount, createdAt, updatedAt }
   quizzes/{id}/private/draft   { quiz: EditorQuiz }  the builder's working copy (answers included)
   quizzes/{id}/versions/{v}    immutable: { questions (with answers), grade, topic…, durationMin, publishedAt }
   quizOrders/{hash}            the admin's drag order per filter (see lib/quizzes.ts)
   Quizzes made before names existed have a `number` instead (shown as "ქვიზი N5"); their
   quizNumbers/{n} reservations are removed when they are deleted.                               */

export interface Taxonomy {
  topics: { id: string; name: string; grades: number[]; archived: boolean }[]
  subtopics: { id: string; topicId: string; name: string; grades: number[]; archived: boolean }[]
}

export async function readTaxonomy(): Promise<Taxonomy> {
  const [t, s] = await Promise.all([db().collection('topics').get(), db().collection('subtopics').get()])
  const order = (d: FirebaseFirestore.DocumentData) => (typeof d.order === 'number' ? d.order : 0)
  return {
    topics: t.docs
      .sort((a, b) => order(a.data()) - order(b.data()))
      .map((d) => ({ id: d.id, name: String(d.data().name ?? d.id), grades: d.data().grades ?? [], archived: d.data().archived === true })),
    subtopics: s.docs
      .sort((a, b) => order(a.data()) - order(b.data()))
      .map((d) => ({
        id: d.id,
        topicId: String(d.data().topicId ?? ''),
        name: String(d.data().name ?? d.id),
        grades: d.data().grades ?? [],
        archived: d.data().archived === true,
      })),
  }
}

/* ---------- list ---------- */

export type QuizAdminStatus = 'draft' | 'published' | 'archived'

export interface AdminQuizRow {
  id: string
  name: string
  createdAt: string
  status: QuizAdminStatus
  grade: number | null
  topicId: string
  subtopicIds: string[]
  questionCount: number
  durationMin: number
  version: number
  unpublishedChanges: boolean
  attemptCount: number
  updatedAt: string
}

const iso = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : '')

export async function listAdminQuizzes(): Promise<AdminQuizRow[]> {
  const snap = await db().collection('quizzes').get()
  return snap.docs
    .map((doc) => {
      const d = doc.data()
      const published = d.status !== 'draft'
      return {
        id: doc.id,
        name: quizTitle(published ? d.name : d.draft?.name, d.number),
        createdAt: iso(d.createdAt),
        status: (['draft', 'published', 'archived'].includes(d.status) ? d.status : 'draft') as QuizAdminStatus,
        grade: published ? (d.grade ?? null) : (d.draft?.grade ?? null),
        topicId: String((published ? d.topicId : d.draft?.topicId) ?? ''),
        subtopicIds: ((published ? d.subtopicIds : d.draft?.subtopicIds) ?? []).filter((x: unknown): x is string => typeof x === 'string'),
        questionCount: Number((published ? d.questionCount : d.draft?.questionCount) ?? 0),
        durationMin: Number((published ? d.durationMin : d.draft?.durationMin) ?? 0),
        version: Number(d.currentVersion ?? 0),
        unpublishedChanges: d.unpublishedChanges === true,
        attemptCount: Number(d.attemptCount ?? 0),
        updatedAt: iso(d.updatedAt),
      }
    })
}

/* ---------- editor ---------- */

export interface EditorLoad {
  id: string
  status: QuizAdminStatus
  version: number
  unpublishedChanges: boolean
  attemptCount: number
  quiz: EditorQuiz
}

/** How many attempts at this quiz really exist (students removed since no longer count). */
export async function countQuizAttempts(quizId: string): Promise<number> {
  return (await db().collection('quizAttempts').where('quizId', '==', quizId).count().get()).data().count
}

/** quizzes/{id}.attemptCount only goes up as attempts start. When it says there are attempts,
 *  check against the real ones and correct it (it was left too high when students were removed). */
async function checkedAttemptCount(ref: FirebaseFirestore.DocumentReference, stored: number): Promise<number> {
  if (stored <= 0) return 0
  const real = await countQuizAttempts(ref.id)
  if (real !== stored) await ref.update({ attemptCount: real }).catch((error) => logError('quizzes: attempt count', error))
  return real
}

export async function readQuizForEditor(id: string): Promise<EditorLoad | null> {
  if (!validId(id)) return null
  const ref = db().doc(`quizzes/${id}`)
  const [main, draft] = await Promise.all([ref.get(), ref.collection('private').doc('draft').get()])
  if (!main.exists) return null
  const d = main.data()!
  let quiz: EditorQuiz | null = draft.exists ? (draft.data()!.quiz as EditorQuiz) : null
  if (!quiz && d.currentVersion) {
    const v = (await ref.collection('versions').doc(String(d.currentVersion)).get()).data()
    if (v) quiz = { name: '', grade: v.grade, topicId: v.topicId, subtopicIds: v.subtopicIds, durationMin: v.durationMin, questions: fromQuestions(v.questions) }
  }
  return {
    id,
    status: d.status,
    version: Number(d.currentVersion ?? 0),
    unpublishedChanges: d.unpublishedChanges === true,
    attemptCount: await checkedAttemptCount(ref, Number(d.attemptCount ?? 0)),
    // Old quizzes had only a number: start their name as "ქვიზი N5" so the tutor can rename them.
    quiz: { ...(quiz ?? emptyQuiz()), name: quiz?.name || (typeof d.number === 'number' ? quizTitle('', d.number) : '') },
  }
}

export class QuizError extends Error {
  constructor(
    message: string,
    public readonly field?: string,
    public readonly issues?: PublishIssue[],
  ) {
    super(message)
  }
}

const validId = (id: string) => /^[A-Za-z0-9_-]{1,128}$/.test(id)

/** Cleans the draft: drops untouched questions so the stored draft matches what the admin wrote. */
function cleanDraft(q: EditorQuiz): EditorQuiz {
  return { ...q, questions: q.questions.filter((x) => !isBlank(x)) }
}

async function checkTaxonomy(grade: Grade, topicId: string, subtopicIds: string[]) {
  const topic = (await db().doc(`topics/${topicId}`).get()).data()
  if (!topic) throw new QuizError('That main topic no longer exists. Choose another.', 'topicId')
  if (!(topic.grades ?? []).includes(grade)) throw new QuizError(`${topic.name} isn’t a grade ${grade} topic. Choose a topic for this grade.`, 'topicId')
  const subs = await db().getAll(...subtopicIds.map((s) => db().doc(`subtopics/${s}`)))
  const names: string[] = []
  for (const s of subs) {
    const d = s.data()
    if (!d || d.topicId !== topicId) throw new QuizError('A chosen subtopic doesn’t belong to this topic. Choose the subtopics again.', 'subtopicIds')
    names.push(String(d.name))
  }
  return { topicName: String(topic.name), subtopicNames: names }
}

export interface SaveResult {
  id: string
  status: QuizAdminStatus
  version: number
  published: boolean
}

/**
 * Saves the draft, and with `publish` also freezes it as a new immutable version that students
 * of the quiz's grade see immediately. Publishing identical content again creates no new version.
 */
export async function saveQuiz(idOrNull: string | null, input: EditorQuiz, actor: string, publish: boolean): Promise<SaveResult> {
  if (idOrNull !== null && !validId(idOrNull)) throw new QuizError('Unknown quiz')
  const draft = cleanDraft(input)

  let ready: ReturnType<typeof toPublishable> | null = null
  let names: { topicName: string; subtopicNames: string[] } | null = null
  if (publish) {
    ready = toPublishable(draft)
    if (!ready.ok) throw new QuizError('Some things need fixing before this quiz can be published.', undefined, ready.issues)
    names = await checkTaxonomy(ready.data.grade, ready.data.topicId, ready.data.subtopicIds)
    const missing = await missingImages(ready.data.questions.flatMap((q) => (q.image ? [q.image.id] : [])))
    if (missing.length) throw new QuizError('A picture in this quiz didn’t finish uploading. Remove it and add it again.')
  }

  const ref = idOrNull ? db().doc(`quizzes/${idOrNull}`) : db().collection('quizzes').doc()
  const imagesBefore = idOrNull ? await draftImageIds(idOrNull) : []
  const result = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (idOrNull && !snap.exists) throw new QuizError('This quiz was deleted.')
    const cur = snap.data() ?? {}

    const now = FieldValue.serverTimestamp()
    const summary = {
      name: draft.name.trim(),
      grade: draft.grade,
      topicId: draft.topicId,
      durationMin: draft.durationMin,
      questionCount: draft.questions.length,
      updatedAt: now,
    }
    let version = Number(cur.currentVersion ?? 0)
    let status: QuizAdminStatus = cur.status ?? 'draft'
    const update: Record<string, unknown> = {
      draft: summary,
      updatedAt: now,
      updatedBy: actor,
      unpublishedChanges: status !== 'draft',
    }

    if (publish && ready?.ok && names) {
      // A hash, not the content itself: the summary document must never contain answers.
      const fp = createHash('sha256').update(fingerprint(ready.data)).digest('hex')
      if (fp !== cur.lastFingerprint) {
        version += 1
        tx.create(ref.collection('versions').doc(String(version)), {
          ...ready.data,
          ...names,
          version,
          publishedAt: now,
          publishedBy: actor,
        })
      }
      status = 'published'
      Object.assign(update, {
        status,
        currentVersion: version,
        lastFingerprint: fp,
        unpublishedChanges: false,
        name: ready.data.name,
        grade: ready.data.grade,
        topicId: ready.data.topicId,
        subtopicIds: ready.data.subtopicIds,
        topicName: names.topicName,
        subtopicNames: names.subtopicNames,
        durationMin: ready.data.durationMin,
        questionCount: ready.data.questions.length,
        totalPoints: ready.data.totalPoints,
        publishedAt: now,
      })
    }

    if (!snap.exists) Object.assign(update, { status: publish ? 'published' : 'draft', attemptCount: 0, createdAt: now, createdBy: actor })
    tx.set(ref, update, { merge: true })
    tx.set(ref.collection('private').doc('draft'), { quiz: draft, updatedAt: now })
    if (publish) {
      tx.create(db().collection('adminAuditLogs').doc(), {
        action: 'quiz.publish',
        actor,
        target: `quizzes/${ref.id}`,
        after: { name: ready?.ok ? ready.data.name : draft.name, version },
        at: now,
      })
    }
    return { id: ref.id, status, version, published: publish }
  })
  // Pictures taken out of the quiz (and never published) go now; the daily sweep catches the rest.
  await pruneQuizImages(ref.id, imagesBefore).catch((error) => logError('quiz: prune images', error))
  return result
}

/** Archived quizzes disappear for students; attempts and versions stay. Unarchiving republishes. */
export async function setQuizArchived(id: string, archived: boolean, actor: string): Promise<QuizAdminStatus> {
  if (!validId(id)) throw new QuizError('Unknown quiz')
  const ref = db().doc(`quizzes/${id}`)
  return db().runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data()
    if (!d) throw new QuizError('This quiz was deleted.')
    const status: QuizAdminStatus = archived ? 'archived' : d.currentVersion ? 'published' : 'draft'
    tx.update(ref, { status, updatedAt: FieldValue.serverTimestamp() })
    tx.create(db().collection('adminAuditLogs').doc(), {
      action: archived ? 'quiz.archive' : 'quiz.unarchive',
      actor,
      target: `quizzes/${id}`,
      at: FieldValue.serverTimestamp(),
    })
    return status
  })
}

/** Deletes a quiz nobody has attempted, with its versions, draft and pictures. Quizzes with
 *  attempts can only be archived (their history stays, pictures included). */
export async function deleteQuiz(id: string, actor: string): Promise<void> {
  if (!validId(id)) throw new QuizError('Unknown quiz')
  const ref = db().doc(`quizzes/${id}`)
  const [versions, images, before] = await Promise.all([ref.collection('versions').listDocuments(), quizImageIds(id), ref.get()])
  const seen = Number(before.data()?.attemptCount ?? 0)
  const real = seen > 0 ? await countQuizAttempts(id) : 0
  await db().runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data()
    if (!d) return
    // Refused while real attempts exist, or if one started since we counted (the counter moved).
    if (real > 0 || Number(d.attemptCount ?? 0) > seen) throw new QuizError('Students have attempted this quiz, so it can only be archived.')
    for (const v of versions) tx.delete(v)
    tx.delete(ref.collection('private').doc('draft'))
    for (const img of images) tx.delete(db().doc(`questionImages/${img}`))
    if (typeof d.number === 'number') tx.delete(db().doc(`quizNumbers/${d.number}`))
    tx.delete(ref)
    tx.create(db().collection('adminAuditLogs').doc(), {
      action: 'quiz.delete',
      actor,
      target: `quizzes/${id}`,
      before: { name: quizTitle(d.name, d.number), status: d.status ?? null, pictures: images.size },
      at: FieldValue.serverTimestamp(),
    })
  })
}


/** Saves the admin's drag order for one filter (grade + topic + subtopics). Quizzes left out of it
 *  (made later) show on top until placed. */
export async function saveQuizOrder(order: QuizOrder, actor: string): Promise<void> {
  const subtopicIds = [...order.subtopicIds].sort()
  const id = createHash('sha256').update(orderKey(order.grade, order.topicId, subtopicIds)).digest('hex').slice(0, 40)
  await db().doc(`quizOrders/${id}`).set({ ...order, subtopicIds, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor })
}

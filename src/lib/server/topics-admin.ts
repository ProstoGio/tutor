import 'server-only'
import { FieldValue } from 'firebase-admin/firestore'
import { kaTopics } from '../i18n/ka-topics'
import { GRADES, type Grade } from '../school-year'
import { db } from './firebase'
import { forgetTopicNames } from './topic-names'

/* The admin's topic tree.
     topics/{id}      { name, nameKa?, grades, order, archived }
     subtopics/{id}   { topicId, name, nameKa?, grades, order, archived }   id = `${topicId}--${slug}`
   `name` is the English name (the key the interface translates); `nameKa` the Georgian one. A name
   given only in Georgian is stored in both. A subtopic's grades are always some of its topic's.

   Archiving hides a topic from new quizzes and from students' filters, but quizzes that already use
   it keep it. Deleting is only allowed while no quiz uses the topic or subtopic. Quizzes and attempts
   keep a copy of the names they were made with, so renaming never rewrites history. */

export class TopicError extends Error {}

export interface SubtopicRow {
  id: string
  name: string
  nameKa: string
  grades: Grade[]
  archived: boolean
  quizCount: number
}

export interface TopicRow extends Omit<SubtopicRow, 'id'> {
  id: string
  subtopics: SubtopicRow[]
}

export interface TopicInput {
  name: string
  nameKa: string
  grades: Grade[]
}

export type TopicKind = 'topic' | 'subtopic'

const ID = /^[A-Za-z0-9_-]{1,120}$/
const MAX_NAME = 80

const order = (d: FirebaseFirestore.DocumentData) => (typeof d.order === 'number' ? d.order : 0)
const gradesOf = (v: unknown): Grade[] => (Array.isArray(v) ? GRADES.filter((g) => v.includes(g)) : [])
const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase()
/** The name the site shows (Georgian), for duplicate checks. */
const shown = (d: FirebaseFirestore.DocumentData) => String(d.nameKa || kaTopics[String(d.name ?? '')] || d.name || '')
const shownInput = (i: TopicInput) => i.nameKa || i.name

function audit(batch: FirebaseFirestore.WriteBatch, entry: Record<string, unknown>) {
  batch.create(db().collection('adminAuditLogs').doc(), { ...entry, at: FieldValue.serverTimestamp() })
}

async function commit(batch: FirebaseFirestore.WriteBatch) {
  await batch.commit()
  forgetTopicNames()
}

/** Checks and tidies a name pair and grade list from the form. */
export function cleanInput(raw: unknown, allowed: readonly Grade[] = GRADES): TopicInput {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const tidy = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
  const en = tidy(r.name)
  const ka = tidy(r.nameKa)
  if (!en && !ka) throw new TopicError('Enter a name.')
  if (en.length > MAX_NAME || ka.length > MAX_NAME) throw new TopicError('Keep the name under 80 characters.')
  const grades = gradesOf(r.grades)
  if (!grades.length) throw new TopicError('Choose at least one grade.')
  if (grades.some((g) => !allowed.includes(g))) throw new TopicError('Choose only grades its main topic is taught in.')
  return { name: en || ka, nameKa: ka, grades }
}

/** A readable id from the English name, or a random one when the name has no Latin letters. */
function slug(name: string) {
  return name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
}

async function freeId(collection: string, prefix: string, name: string) {
  const base = slug(name)
  if (base) {
    for (let i = 1; i < 50; i++) {
      const id = `${prefix}${i === 1 ? base : `${base}-${i}`}`
      if (!(await db().doc(`${collection}/${id}`).get()).exists) return id
    }
  }
  return `${prefix}${db().collection(collection).doc().id}`
}

/** How many quizzes (any status) use each topic and subtopic. */
async function quizUsage() {
  const snap = await db().collection('quizzes').get()
  const topics = new Map<string, number>()
  const subs = new Map<string, number>()
  for (const doc of snap.docs) {
    const q = doc.data()
    if (typeof q.topicId === 'string') topics.set(q.topicId, (topics.get(q.topicId) ?? 0) + 1)
    for (const s of Array.isArray(q.subtopicIds) ? q.subtopicIds : []) if (typeof s === 'string') subs.set(s, (subs.get(s) ?? 0) + 1)
  }
  return { topics, subs }
}

export async function readTopicTree(): Promise<TopicRow[]> {
  const [t, s, usage] = await Promise.all([db().collection('topics').get(), db().collection('subtopics').get(), quizUsage()])
  const row = (id: string, d: FirebaseFirestore.DocumentData, count: number): SubtopicRow => {
    const name = String(d.name ?? id)
    return {
      id,
      name,
      // Built-in topics have their Georgian name in the dictionary until the tutor saves one.
      nameKa: typeof d.nameKa === 'string' && d.nameKa ? d.nameKa : (kaTopics[name] ?? ''),
      grades: gradesOf(d.grades),
      archived: d.archived === true,
      quizCount: count,
    }
  }
  const subDocs = s.docs.sort((a, b) => order(a.data()) - order(b.data()))
  return t.docs
    .sort((a, b) => order(a.data()) - order(b.data()))
    .map((doc) => ({
      ...row(doc.id, doc.data(), usage.topics.get(doc.id) ?? 0),
      subtopics: subDocs.filter((x) => x.data().topicId === doc.id).map((x) => row(x.id, x.data(), usage.subs.get(x.id) ?? 0)),
    }))
}

async function topicDoc(id: string) {
  if (!ID.test(id)) throw new TopicError('That topic no longer exists.')
  const ref = db().doc(`topics/${id}`)
  const d = (await ref.get()).data()
  if (!d) throw new TopicError('That topic no longer exists.')
  return { ref, d }
}

async function subtopicDoc(id: string) {
  if (!ID.test(id)) throw new TopicError('That subtopic no longer exists.')
  const ref = db().doc(`subtopics/${id}`)
  const d = (await ref.get()).data()
  if (!d) throw new TopicError('That subtopic no longer exists.')
  return { ref, d }
}

const subtopicsOf = async (topicId: string) => (await db().collection('subtopics').where('topicId', '==', topicId).get()).docs

/** Creates a topic (id null) or saves its names and grades. Narrowing a topic's grades narrows its
 *  subtopics too; a subtopic that would be left with no grade stops the save. */
export async function saveTopic(id: string | null, raw: unknown, actor: string): Promise<{ id: string }> {
  const input = cleanInput(raw)
  const all = await db().collection('topics').get()
  if (all.docs.some((d) => d.id !== id && sameName(shown(d.data()), shownInput(input))))
    throw new TopicError('A topic with this name already exists.')

  const batch = db().batch()
  const fields = { name: input.name, nameKa: input.nameKa || FieldValue.delete(), grades: input.grades }
  if (id === null) {
    const newId = await freeId('topics', '', input.name)
    const last = Math.max(-1, ...all.docs.map((d) => order(d.data())))
    batch.set(db().doc(`topics/${newId}`), { ...fields, nameKa: input.nameKa || null, order: last + 1, archived: false })
    audit(batch, { action: 'topic.create', actor, target: `topics/${newId}`, after: input })
    await commit(batch)
    return { id: newId }
  }

  const { ref, d } = await topicDoc(id)
  for (const sub of await subtopicsOf(id)) {
    const s = sub.data()
    const old = gradesOf(s.grades)
    const kept = old.filter((g) => input.grades.includes(g))
    if (kept.length === old.length) continue
    if (!kept.length && s.archived !== true)
      throw new TopicError(`“${String(s.name)}” is only taught in grades this topic would lose. Change its grades or archive it first.`)
    batch.update(sub.ref, { grades: kept })
  }
  batch.update(ref, fields)
  audit(batch, { action: 'topic.update', actor, target: ref.path, before: { name: d.name, nameKa: d.nameKa ?? '', grades: d.grades }, after: input })
  await commit(batch)
  return { id }
}

/** Creates a subtopic under a topic (id null) or saves it. Its grades must be some of the topic's. */
export async function saveSubtopic(topicId: string, id: string | null, raw: unknown, actor: string): Promise<{ id: string }> {
  const topic = await topicDoc(topicId)
  const input = cleanInput(raw, gradesOf(topic.d.grades))
  const siblings = await subtopicsOf(topicId)
  if (siblings.some((d) => d.id !== id && sameName(shown(d.data()), shownInput(input))))
    throw new TopicError('This topic already has a subtopic with this name.')

  const batch = db().batch()
  if (id === null) {
    const newId = await freeId('subtopics', `${topicId}--`, input.name)
    const last = Math.max(-1, ...siblings.map((d) => order(d.data())))
    batch.set(db().doc(`subtopics/${newId}`), { topicId, name: input.name, nameKa: input.nameKa || null, grades: input.grades, order: last + 1, archived: false })
    audit(batch, { action: 'subtopic.create', actor, target: `subtopics/${newId}`, after: input })
    await commit(batch)
    return { id: newId }
  }

  const { ref, d } = await subtopicDoc(id)
  if (d.topicId !== topicId) throw new TopicError('That subtopic no longer exists.')
  batch.update(ref, { name: input.name, nameKa: input.nameKa || FieldValue.delete(), grades: input.grades })
  audit(batch, { action: 'subtopic.update', actor, target: ref.path, before: { name: d.name, nameKa: d.nameKa ?? '', grades: d.grades }, after: input })
  await commit(batch)
  return { id }
}

/** Archives or restores. A subtopic left with no grades gets its topic's grades back on restore. */
export async function setTopicArchived(kind: TopicKind, id: string, archived: boolean, actor: string) {
  const batch = db().batch()
  if (kind === 'topic') {
    const { ref } = await topicDoc(id)
    batch.update(ref, { archived })
    audit(batch, { action: archived ? 'topic.archive' : 'topic.restore', actor, target: ref.path })
  } else {
    const { ref, d } = await subtopicDoc(id)
    const patch: Record<string, unknown> = { archived }
    if (!archived && !gradesOf(d.grades).length) patch.grades = gradesOf((await topicDoc(String(d.topicId))).d.grades)
    batch.update(ref, patch)
    audit(batch, { action: archived ? 'subtopic.archive' : 'subtopic.restore', actor, target: ref.path })
  }
  await commit(batch)
}

/** Moves a topic, or a subtopic within its topic, one place up (-1) or down (1). */
export async function moveTopic(kind: TopicKind, id: string, step: -1 | 1, actor: string) {
  const parent = kind === 'subtopic' ? String((await subtopicDoc(id)).d.topicId) : null
  if (kind === 'topic') await topicDoc(id)
  const docs = (parent === null ? (await db().collection('topics').get()).docs : await subtopicsOf(parent)).sort(
    (a, b) => order(a.data()) - order(b.data()),
  )
  const from = docs.findIndex((d) => d.id === id)
  const to = from + step
  if (from < 0 || to < 0 || to >= docs.length) return
  ;[docs[from], docs[to]] = [docs[to], docs[from]]
  const batch = db().batch()
  docs.forEach((d, i) => {
    if (order(d.data()) !== i) batch.update(d.ref, { order: i })
  })
  audit(batch, { action: `${kind}.move`, actor, target: `${kind === 'topic' ? 'topics' : 'subtopics'}/${id}`, after: { position: to + 1 } })
  await commit(batch)
}

/** Deletes a topic (with its subtopics) or a subtopic, only while no quiz uses it. */
export async function deleteTopic(kind: TopicKind, id: string, actor: string): Promise<{ name: string }> {
  const usage = await quizUsage()
  const batch = db().batch()
  if (kind === 'topic') {
    const { ref, d } = await topicDoc(id)
    const subs = await subtopicsOf(id)
    if ((usage.topics.get(id) ?? 0) > 0 || subs.some((s) => (usage.subs.get(s.id) ?? 0) > 0))
      throw new TopicError('Quizzes use this topic, so it can’t be deleted. Archive it instead.')
    for (const s of subs) batch.delete(s.ref)
    batch.delete(ref)
    audit(batch, { action: 'topic.delete', actor, target: ref.path, before: { name: d.name, grades: d.grades, subtopics: subs.map((s) => s.data().name) } })
    await commit(batch)
    return { name: String(d.name) }
  }
  const { ref, d } = await subtopicDoc(id)
  if ((usage.subs.get(id) ?? 0) > 0) throw new TopicError('Quizzes use this subtopic, so it can’t be deleted. Archive it instead.')
  batch.delete(ref)
  audit(batch, { action: 'subtopic.delete', actor, target: ref.path, before: { name: d.name, grades: d.grades } })
  await commit(batch)
  return { name: String(d.name) }
}

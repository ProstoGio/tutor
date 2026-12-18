import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeFirestore } from '../helpers/fake-firestore'

let fake = fakeFirestore()
vi.mock('@/lib/server/firebase', () => ({ db: () => fake }))
vi.mock('@/lib/server/http', () => ({ logError: () => {} }))
vi.mock('firebase-admin/firestore', () => ({ FieldValue: { serverTimestamp: () => 'now', delete: () => 'DELETE' } }))

const { readTopicTree, saveTopic, saveSubtopic, setTopicArchived, moveTopic, deleteTopic } = await import('@/lib/server/topics-admin')
const { topicNamesKa, forgetTopicNames } = await import('@/lib/server/topic-names')

const docs = (prefix: string) => [...fake.store.entries()].filter(([k]) => k.startsWith(prefix))

beforeEach(() => {
  forgetTopicNames()
  fake = fakeFirestore({
    'topics/kinematics': { name: 'Kinematics', grades: [7, 9], order: 0, archived: false },
    'topics/optics': { name: 'Optics', grades: [11], order: 1, archived: false },
    'subtopics/kinematics--uniform': { topicId: 'kinematics', name: 'Uniform motion', grades: [7, 9], order: 0, archived: false },
    'subtopics/kinematics--free-fall': { topicId: 'kinematics', name: 'Free fall', grades: [9], order: 1, archived: false },
    'subtopics/optics--lenses': { topicId: 'optics', name: 'Lenses', grades: [11], order: 0, archived: false },
    'quizzes/q1': { topicId: 'optics', subtopicIds: ['optics--lenses'], grade: 11 },
  })
})

describe('reading', () => {
  it('lists topics in order with their subtopics, quiz counts and built-in Georgian names', async () => {
    const tree = await readTopicTree()
    expect(tree.map((t) => t.id)).toEqual(['kinematics', 'optics'])
    expect(tree[0].nameKa).toBe('კინემატიკა')
    expect(tree[0].subtopics.map((s) => s.id)).toEqual(['kinematics--uniform', 'kinematics--free-fall'])
    expect(tree[1].quizCount).toBe(1)
    expect(tree[1].subtopics[0].quizCount).toBe(1)
  })
})

describe('saving topics', () => {
  it('creates a topic at the end with a readable id and an audit entry', async () => {
    const { id } = await saveTopic(null, { name: '  Special   relativity ', nameKa: 'ფარდობითობა', grades: [12] }, 'admin')
    expect(id).toBe('special-relativity')
    expect(fake.store.get('topics/special-relativity')).toMatchObject({ name: 'Special relativity', nameKa: 'ფარდობითობა', grades: [12], order: 2, archived: false })
    expect(docs('adminAuditLogs/').some(([, d]) => d.action === 'topic.create')).toBe(true)
  })

  it('accepts a Georgian-only name and gives it a random id', async () => {
    const { id } = await saveTopic(null, { name: '', nameKa: 'ასტროფიზიკა', grades: [12] }, 'admin')
    expect(id).not.toBe('')
    expect(fake.store.get(`topics/${id}`)).toMatchObject({ name: 'ასტროფიზიკა', nameKa: 'ასტროფიზიკა' })
  })

  it('refuses empty names, no grades, unknown grades and duplicate names', async () => {
    await expect(saveTopic(null, { name: ' ', nameKa: '', grades: [9] }, 'a')).rejects.toThrow('Enter a name')
    await expect(saveTopic(null, { name: 'Waves', grades: [] }, 'a')).rejects.toThrow('at least one grade')
    await expect(saveTopic(null, { name: 'Waves', grades: [13] }, 'a')).rejects.toThrow('at least one grade')
    await expect(saveTopic(null, { name: '', nameKa: 'ოპტიკა', grades: [11] }, 'a')).rejects.toThrow('already exists')
  })

  it('narrows subtopic grades when the topic loses a grade', async () => {
    await saveTopic('kinematics', { name: 'Kinematics', nameKa: 'კინემატიკა', grades: [9] }, 'admin')
    expect(fake.store.get('subtopics/kinematics--uniform')?.grades).toEqual([9])
    expect(fake.store.get('topics/kinematics')?.grades).toEqual([9])
  })

  it('refuses a change that would leave a subtopic with no grade', async () => {
    await expect(saveTopic('kinematics', { name: 'Kinematics', grades: [7] }, 'admin')).rejects.toThrow('Free fall')
    expect(fake.store.get('topics/kinematics')?.grades).toEqual([7, 9])
  })
})

describe('saving subtopics', () => {
  it('creates a subtopic inside the topic’s grades', async () => {
    const { id } = await saveSubtopic('kinematics', null, { name: 'Projectile motion', grades: [9] }, 'admin')
    expect(id).toBe('kinematics--projectile-motion')
    expect(fake.store.get(`subtopics/${id}`)).toMatchObject({ topicId: 'kinematics', grades: [9], order: 2 })
  })

  it('refuses grades the topic isn’t taught in and duplicate names within the topic', async () => {
    await expect(saveSubtopic('kinematics', null, { name: 'Orbits', grades: [10] }, 'a')).rejects.toThrow('main topic is taught in')
    await expect(saveSubtopic('kinematics', null, { nameKa: 'თავისუფალი ვარდნა', grades: [9] }, 'a')).rejects.toThrow('already has')
    await expect(saveSubtopic('optics', null, { name: 'Free fall', grades: [11] }, 'a')).resolves.toBeTruthy()
  })
})

describe('archive, order and delete', () => {
  it('archives and restores', async () => {
    await setTopicArchived('subtopic', 'kinematics--free-fall', true, 'admin')
    expect(fake.store.get('subtopics/kinematics--free-fall')?.archived).toBe(true)
    await setTopicArchived('subtopic', 'kinematics--free-fall', false, 'admin')
    expect(fake.store.get('subtopics/kinematics--free-fall')?.archived).toBe(false)
  })

  it('moves a topic and renumbers the order', async () => {
    await moveTopic('topic', 'optics', -1, 'admin')
    expect((await readTopicTree()).map((t) => t.id)).toEqual(['optics', 'kinematics'])
    await moveTopic('topic', 'optics', -1, 'admin') // already first: nothing happens
    expect((await readTopicTree()).map((t) => t.id)).toEqual(['optics', 'kinematics'])
  })

  it('deletes an unused topic with its subtopics, but never one a quiz uses', async () => {
    await expect(deleteTopic('topic', 'optics', 'admin')).rejects.toThrow('Archive it instead')
    await expect(deleteTopic('subtopic', 'optics--lenses', 'admin')).rejects.toThrow('Archive it instead')
    await deleteTopic('topic', 'kinematics', 'admin')
    expect(fake.store.has('topics/kinematics')).toBe(false)
    expect(docs('subtopics/kinematics--')).toEqual([])
  })

  it('refuses unknown or malformed ids', async () => {
    await expect(setTopicArchived('topic', '../users/x', true, 'admin')).rejects.toThrow('no longer exists')
    await expect(deleteTopic('subtopic', 'nope', 'admin')).rejects.toThrow('no longer exists')
  })
})

describe('Georgian names for translation', () => {
  it('maps English names to the Georgian ones the tutor saved, refreshed after an edit', async () => {
    await saveTopic('optics', { name: 'Optics', nameKa: 'ოპტიკა (ახალი)', grades: [11] }, 'admin')
    expect((await topicNamesKa())['Optics']).toBe('ოპტიკა (ახალი)')
  })
})

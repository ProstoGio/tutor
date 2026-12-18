import { describe, expect, it, vi } from 'vitest'
import { toPublishable, emptyQuestion, editorQuizSchema } from '@/lib/quiz-editor'
import { toPublicQuestion, questionSchema } from '@/lib/schema'
import { fakeFirestore } from '../helpers/fake-firestore'

let fake = fakeFirestore()
vi.mock('@/lib/server/firebase', () => ({ db: () => fake }))
const images = await import('@/lib/server/images')

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const webp = new Uint8Array([...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WEBP'].map((c) => c.charCodeAt(0))))
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0])
const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')

describe('question pictures', () => {
  it('knows a picture by its own bytes, not its name', () => {
    expect(images.sniffImage(png)).toBe('image/png')
    expect(images.sniffImage(webp)).toBe('image/webp')
    expect(images.sniffImage(jpeg)).toBe('image/jpeg')
    expect(images.sniffImage(svg)).toBeNull()
    expect(images.sniffImage(new Uint8Array())).toBeNull()
  })

  it('saves a picture under a random id and refuses anything else', async () => {
    fake = fakeFirestore()
    const saved = await images.saveImage(webp, 800, 600, 'tutor@example.com')
    expect(saved.id).toMatch(/^img_[A-Za-z0-9_-]{24}$/)
    expect(fake.store.get(`questionImages/${saved.id}`)).toMatchObject({ type: 'image/webp', w: 800, h: 600, uploadedBy: 'tutor@example.com' })
    expect((await images.readImage(saved.id))?.type).toBe('image/webp')
    expect(await images.readImage('../users/u1')).toBeNull()
    expect(await images.missingImages([saved.id, 'img_aaaaaaaaaaaaaaaaaaaaaaaa'])).toEqual(['img_aaaaaaaaaaaaaaaaaaaaaaaa'])

    await expect(images.saveImage(svg, 10, 10, 't')).rejects.toThrow('JPEG, PNG or WebP')
    await expect(images.saveImage(new Uint8Array(images.MAX_IMAGE_BYTES + 1).fill(0xff), 10, 10, 't')).rejects.toThrow('too large')
    await expect(images.saveImage(png, 0, 10, 't')).rejects.toThrow('couldn’t be read')
  })

  it('carries a question’s picture from the editor to students', () => {
    const image = { id: 'img_abcdefghijklmnopqrstuvwx', w: 640, h: 480, alt: 'Inclined plane' }
    const q = { ...emptyQuestion('single'), prompt: 'Find the force', image }
    q.options[0] = { ...q.options[0], text: '5 N', correct: true }
    q.options[1] = { ...q.options[1], text: '10 N' }
    expect(editorQuizSchema.shape.questions.element.safeParse(q).success).toBe(true)
    expect(editorQuizSchema.shape.questions.element.safeParse({ ...q, image: { ...image, id: 'evil/../x' } }).success).toBe(false)

    const ready = toPublishable({ name: 'Optics', grade: 10, topicId: 't', subtopicIds: ['s'], durationMin: 10, questions: [q] })
    if (!ready.ok) throw new Error('not publishable')
    expect(ready.data.questions[0].image).toEqual(image)
    expect(toPublicQuestion(questionSchema.parse(ready.data.questions[0])).image).toEqual(image)

    // A picture alone is enough to keep a question when saving.
    const pictureOnly = { ...emptyQuestion('single'), image }
    const draft = toPublishable({ name: 'Optics', grade: 10, topicId: 't', subtopicIds: ['s'], durationMin: 10, questions: [pictureOnly] })
    expect(draft.ok).toBe(false)
    if (!draft.ok) expect(draft.issues.some((i) => i.where === pictureOnly.id)).toBe(true)
  })
})

describe('picture cleanup', () => {
  const img = (n: number) => `img_${String(n).padStart(24, 'x')}`
  const q = (id: string, image?: string) => ({ id, type: 'long', prompt: 'p', points: 1, ...(image ? { image: { id: image, w: 1, h: 1, alt: '' } } : {}) })
  const stored = (ms: number) => ({ type: 'image/png', uploadedAt: { toMillis: () => ms } })
  const NOW = 10 * 24 * 3600_000

  it('keeps published and drafted pictures, deletes the rest', async () => {
    fake = fakeFirestore({
      'quizzes/a': { status: 'published' },
      'quizzes/a/private/draft': { quiz: { questions: [q('1', img(1))] } },
      'quizzes/a/versions/1': { questions: [q('1', img(2))] },
      [`questionImages/${img(1)}`]: stored(0),
      [`questionImages/${img(2)}`]: stored(0),
      [`questionImages/${img(3)}`]: stored(0), // removed before saving, long ago
      [`questionImages/${img(4)}`]: stored(NOW - 3600_000), // uploaded an hour ago: someone may be writing
    })
    expect([...(await images.quizImageIds('a'))].sort()).toEqual([img(1), img(2)])
    expect(await images.sweepImages(NOW)).toEqual({ checked: 4, deleted: 1 })
    expect(fake.store.has(`questionImages/${img(3)}`)).toBe(false)
    expect(fake.store.has(`questionImages/${img(4)}`)).toBe(true)

    // A picture dropped from the draft goes at once unless a published version still shows it.
    fake.store.set('quizzes/a/private/draft', { quiz: { questions: [q('1')] } })
    expect(await images.pruneQuizImages('a', [img(1), img(2)])).toBe(1)
    expect(fake.store.has(`questionImages/${img(1)}`)).toBe(false)
    expect(fake.store.has(`questionImages/${img(2)}`)).toBe(true)
  })
})

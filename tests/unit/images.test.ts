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

    const ready = toPublishable({ number: null, grade: 10, topicId: 't', subtopicIds: ['s'], durationMin: 10, questions: [q] })
    if (!ready.ok) throw new Error('not publishable')
    expect(ready.data.questions[0].image).toEqual(image)
    expect(toPublicQuestion(questionSchema.parse(ready.data.questions[0])).image).toEqual(image)

    // A picture alone is enough to keep a question when saving.
    const pictureOnly = { ...emptyQuestion('single'), image }
    const draft = toPublishable({ number: null, grade: 10, topicId: 't', subtopicIds: ['s'], durationMin: 10, questions: [pictureOnly] })
    expect(draft.ok).toBe(false)
    if (!draft.ok) expect(draft.issues.some((i) => i.where === pictureOnly.id)).toBe(true)
  })
})

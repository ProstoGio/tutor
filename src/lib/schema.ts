/* Shared types and validation. The browser uses these for instant feedback; the server re-validates
   with the same schemas and never trusts anything else the browser sends. */

import { z } from 'zod'
import type { Slot } from './schedule'
import { GRADES, isSchoolYearId, isValidMonthDay, type Grade, type StudentStatus } from './school-year'

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string; field?: string }

const trimmed = (max: number) => z.string().trim().max(max)
const gradeSchema = z.number().int().refine((g): g is Grade => (GRADES as readonly number[]).includes(g), 'Choose a grade from 7 to 12')

/* ---------- registration ---------- */

/** Accepts Georgian numbers (+995 5XX XXX XXX or 5XX XXX XXX) and other international numbers. */
const phoneSchema = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s\-().]/g, ''))
  .refine((s) => /^\+?\d{9,15}$/.test(s), 'Enter a phone number, for example +995 555 12 34 56')

const dobSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter your date of birth')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`)
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return false
    const age = (Date.now() - d.getTime()) / (365.25 * 86_400_000)
    return age >= 8 && age <= 100
  }, 'Enter a real date of birth')

export const profileFieldsSchema = z.object({
  name: trimmed(60).min(1, 'Enter your name'),
  surname: trimmed(60).min(1, 'Enter your surname'),
  grade: gradeSchema,
  dateOfBirth: dobSchema,
  phone: phoneSchema,
})

export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(128, 'Use at most 128 characters')
  .refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), 'Use at least one letter and one number')

export const registerFormSchema = profileFieldsSchema.extend({
  // Trim before validating: phone keyboards often append a space after autocomplete.
  email: z.string().trim().toLowerCase().max(254, 'Use at most 254 characters').pipe(z.email('Enter a valid email address')),
  password: passwordSchema,
})
export type RegisterForm = z.input<typeof registerFormSchema>
export type ProfileFields = z.output<typeof profileFieldsSchema>

/* ---------- users ---------- */

export interface StudentProfile {
  uid: string
  email: string
  name: string
  surname: string
  grade: Grade
  status: StudentStatus
  /** First school year on Tutor; the year switcher starts here. */
  joinedYearId: string
  currentYearId: string
  createdAt: string
  /** Weekly lessons with the tutor; the student sees these too. */
  schedule: Slot[]
}

/* ---------- topics ---------- */

export const topicInputSchema = z.object({
  id: z.string().optional(),
  name: trimmed(80).min(1, 'Enter a topic name'),
  grades: z.array(gradeSchema).min(1, 'Choose at least one grade'),
})

export const subtopicInputSchema = z.object({
  id: z.string().optional(),
  topicId: z.string().min(1),
  name: trimmed(80).min(1, 'Enter a subtopic name'),
  grades: z.array(gradeSchema).min(1, 'Choose at least one grade'),
})

export interface Topic {
  id: string
  name: string
  grades: Grade[]
  order: number
  archived: boolean
}

export interface Subtopic extends Topic {
  topicId: string
}

/* ---------- questions ---------- */

const optionSchema = z.object({
  id: z.string().min(1).max(40),
  text: trimmed(500).min(1, 'Option text is empty'),
  correct: z.boolean(),
})

/* ---------- question images ---------- */

/** Ids are random and unguessable; the bytes live in questionImages/{id} (see server/images.ts). */
export const IMAGE_ID = /^img_[A-Za-z0-9_-]{20,40}$/

export const questionImageSchema = z.object({
  id: z.string().regex(IMAGE_ID),
  /** Pixel size, so the page reserves the right space before the image loads. */
  w: z.number().int().min(1).max(4096),
  h: z.number().int().min(1).max(4096),
  /** What the picture shows, for screen readers. */
  alt: trimmed(300).default(''),
})
export type QuestionImage = z.output<typeof questionImageSchema>

const base = {
  id: z.string().min(1).max(40),
  prompt: trimmed(4000).min(1, 'Write the question'),
  points: z.number().int().min(1).max(100).default(1),
  /** Shown under the question text. */
  image: questionImageSchema.optional(),
}

export const questionSchema = z.discriminatedUnion('type', [
  z
    .object({ ...base, type: z.literal('single'), options: z.array(optionSchema).min(2, 'Add at least two options').max(12) })
    .refine((q) => q.options.filter((o) => o.correct).length === 1, { message: 'Mark exactly one correct option', path: ['options'] }),
  z
    .object({ ...base, type: z.literal('multiple'), options: z.array(optionSchema).min(2, 'Add at least two options').max(12) })
    .refine((q) => q.options.some((o) => o.correct), { message: 'Mark at least one correct option', path: ['options'] }),
  z.object({
    ...base,
    type: z.literal('short'),
    accepted: z.array(trimmed(200).min(1)).min(1, 'Add at least one accepted answer').max(20),
    numeric: z.boolean().default(false),
    tolerance: z
      .object({ abs: z.number().min(0).optional(), rel: z.number().min(0).max(1).optional() })
      .optional(),
  }),
  z.object({
    ...base,
    type: z.literal('long'),
    /** Shown to the admin when reviewing; never to students before submission. */
    guidance: trimmed(4000).default(''),
  }),
])

export type Question = z.output<typeof questionSchema>
export type QuestionType = Question['type']

export type AnswerValue = string | string[]

export const answerValueSchema = z.union([z.string().max(10_000), z.array(z.string().max(40)).max(12)])

/** 'partial' only comes from the tutor marking a written answer with some, not all, of its points. */
export type QuestionStatus = 'correct' | 'partial' | 'incorrect' | 'unanswered' | 'pending'
export interface QuestionResult {
  status: QuestionStatus
  awarded: number
  possible: number
  /** Set when an admin reviews a long answer. */
  feedback?: string
}

/** What a student sees while attempting: no answer keys, no guidance. */
type PublicBase = { id: string; prompt: string; points: number; image?: QuestionImage }
export type PublicQuestion =
  | (PublicBase & { type: 'single' | 'multiple'; options: { id: string; text: string }[] })
  | (PublicBase & { type: 'short'; numeric: boolean })
  | (PublicBase & { type: 'long' })

export function toPublicQuestion(q: Question): PublicQuestion {
  const b: PublicBase = { id: q.id, prompt: q.prompt, points: q.points, ...(q.image ? { image: q.image } : {}) }
  switch (q.type) {
    case 'single':
    case 'multiple':
      return { ...b, type: q.type, options: q.options.map(({ id, text }) => ({ id, text })) }
    case 'short':
      return { ...b, type: 'short', numeric: q.numeric }
    case 'long':
      return { ...b, type: 'long' }
  }
}

/* ---------- quizzes ---------- */

export const quizInputSchema = z.object({
  id: z.string().optional(),
  /** Optional: when empty the next free number is assigned. Numbers are unique across all grades. */
  number: z.number().int().min(1).max(100_000).optional(),
  grade: gradeSchema,
  topicId: z.string().min(1, 'Choose a main topic'),
  subtopicIds: z.array(z.string().min(1)).min(1, 'Choose at least one subtopic').max(30),
  durationMin: z.number().int().min(1, 'At least 1 minute').max(600, 'At most 600 minutes'),
  questions: z.array(questionSchema).min(1, 'Add at least one question').max(100),
  publish: z.boolean(),
})
export type QuizInput = z.input<typeof quizInputSchema>

export type QuizStatus = 'draft' | 'published' | 'archived'

export interface QuizSummary {
  id: string
  number: number
  grade: Grade
  topicId: string
  topicName: string
  subtopicIds: string[]
  subtopicNames: string[]
  durationMin: number
  questionCount: number
  totalPoints: number
  status: QuizStatus
  version: number
  updatedAt: string
}

/* ---------- settings ---------- */

const isSummer2 = (md: string, a: string, b: string) => (a <= b ? md >= a && md <= b : md >= a || md <= b)

export const calendarSettingsSchema = z
  .object({
    summerStart: z.string().refine(isValidMonthDay, 'Use MM-DD'),
    summerEnd: z.string().refine(isValidMonthDay, 'Use MM-DD'),
    semesterTwoStart: z.string().refine(isValidMonthDay, 'Use MM-DD'),
  })
  .refine((s) => s.summerStart !== s.summerEnd, { message: 'Summer must span more than one day', path: ['summerEnd'] })
  // Semester two must start inside the school year's teaching months (October to June); a start in
  // July–September would leave one semester empty.
  .refine((s) => !['07', '08', '09'].includes(s.semesterTwoStart.slice(0, 2)), {
    message: 'Semester two must start between October and June',
    path: ['semesterTwoStart'],
  })
  .refine((s) => !isSummer2(s.semesterTwoStart, s.summerStart, s.summerEnd), {
    message: 'Semester two can’t start during the summer break',
    path: ['semesterTwoStart'],
  })

export const schoolYearIdSchema = z.string().refine(isSchoolYearId, 'Invalid school year')

/* Private student info (tutor only) lives in src/lib/server/student-admin.ts. */

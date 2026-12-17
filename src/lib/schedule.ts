import { z } from 'zod'
import { tbilisiDay, weekdayMon0, type DayKey } from './school-year'

/* A student's weekly lesson times with the tutor. Stored on users/{uid}.schedule so both the
   student and the tutor can see it; weekday 0 = Monday … 6 = Sunday, times in Tbilisi time. */

export interface Slot {
  weekday: number
  start: string // "HH:MM"
  end: string
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
export const MAX_SLOTS = 14

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

export const slotSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    start: z.string().regex(TIME, 'Use a time like 16:30'),
    end: z.string().regex(TIME, 'Use a time like 17:30'),
  })
  .refine((s) => minutes(s.end) > minutes(s.start), { message: 'A lesson has to end after it starts', path: ['end'] })

export const scheduleSchema = z
  .array(slotSchema)
  .max(MAX_SLOTS, `At most ${MAX_SLOTS} lessons a week`)
  .transform(sortSlots)
  .superRefine((slots, ctx) => {
    for (let i = 1; i < slots.length; i++) {
      const a = slots[i - 1]
      const b = slots[i]
      if (a.weekday === b.weekday && minutes(b.start) < minutes(a.end)) {
        ctx.addIssue({ code: 'custom', message: `Two lessons overlap on ${WEEKDAYS[a.weekday]}`, path: [i] })
        return
      }
    }
  })

export function sortSlots(slots: Slot[]): Slot[] {
  return [...slots].sort((a, b) => a.weekday - b.weekday || minutes(a.start) - minutes(b.start))
}

/** Reads a stored schedule, dropping anything malformed rather than failing the whole page. */
export function parseSchedule(raw: unknown): Slot[] {
  if (!Array.isArray(raw)) return []
  return sortSlots(raw.flatMap((s) => (slotSchema.safeParse(s).success ? [s as Slot] : [])))
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const

export const durationMin = (s: Slot) => minutes(s.end) - minutes(s.start)

/** Today's lessons across students, earliest first. */
export function lessonsOn<T extends { schedule: Slot[] }>(people: T[], day: DayKey = tbilisiDay()): { person: T; slot: Slot }[] {
  const wd = weekdayMon0(day)
  return people
    .flatMap((person) => person.schedule.filter((s) => s.weekday === wd).map((slot) => ({ person, slot })))
    .sort((a, b) => minutes(a.slot.start) - minutes(b.slot.start))
}

/** The day's lessons gathered by time: everyone with the same start and end shares one group
 *  (a group lesson), earliest first; people inside a group are in alphabetical order. */
export function lessonGroups<T extends { schedule: Slot[]; name: string; surname: string }>(
  people: T[],
  day: DayKey = tbilisiDay(),
): { start: string; end: string; people: T[] }[] {
  const groups = new Map<string, { start: string; end: string; people: T[] }>()
  for (const { person, slot } of lessonsOn(people, day)) {
    const key = `${slot.start}-${slot.end}`
    const g = groups.get(key) ?? { start: slot.start, end: slot.end, people: [] }
    g.people.push(person)
    groups.set(key, g)
  }
  const byName = (a: T, b: T) => `${a.name} ${a.surname}`.localeCompare(`${b.name} ${b.surname}`)
  return [...groups.values()]
    .map((g) => ({ ...g, people: g.people.sort(byName) }))
    .sort((a, b) => minutes(a.start) - minutes(b.start) || minutes(a.end) - minutes(b.end))
}

/** Where "now" (minutes since midnight, Tbilisi) is relative to a lesson. */
export function lessonState(slot: Slot, nowMin: number): 'done' | 'now' | 'next' {
  if (nowMin >= minutes(slot.end)) return 'done'
  if (nowMin >= minutes(slot.start)) return 'now'
  return 'next'
}

export function tbilisiMinutes(at: Date = new Date()): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tbilisi', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(at)
    .split(':')
    .map(Number)
  return h * 60 + m
}

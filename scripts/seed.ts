/* Initialises Firestore. Safe to run more than once: it only creates what is missing and never
   overwrites settings or topics the admin has changed.

     npm run seed

   Creates: appSettings/global (summer Jun 15–Aug 31, semester two from Jan 1, current school year),
            counters/quizNumber, and the draft curriculum (topics + subtopics) from src/data/curriculum.ts. */

import { FieldValue } from 'firebase-admin/firestore'
import { CURRICULUM } from '../src/data/curriculum'
import { currentSchoolYear, DEFAULT_CALENDAR_SETTINGS } from '../src/lib/school-year'
import { scriptDb, runScript } from './_firebase'

runScript(async () => {
  const db = scriptDb()
  let created = 0

  const settingsRef = db.doc('appSettings/global')
  if (!(await settingsRef.get()).exists) {
    await settingsRef.set({
      ...DEFAULT_CALENDAR_SETTINGS,
      currentSchoolYear: currentSchoolYear(),
      updatedAt: FieldValue.serverTimestamp(),
    })
    created++
    console.log('• appSettings/global created (summer 06-15 → 08-31, semester two from 01-01)')
  }

  const counterRef = db.doc('counters/quizNumber')
  if (!(await counterRef.get()).exists) {
    await counterRef.set({ next: 1 })
    created++
  }

  const batch = db.batch()
  let pending = 0
  for (const [i, topic] of CURRICULUM.entries()) {
    const topicRef = db.doc(`topics/${topic.id}`)
    if (!(await topicRef.get()).exists) {
      batch.set(topicRef, { name: topic.name, grades: topic.grades, order: i, archived: false })
      pending++
    }
    for (const [j, sub] of topic.subtopics.entries()) {
      const id = `${topic.id}--${sub.id}`
      const subRef = db.doc(`subtopics/${id}`)
      if (!(await subRef.get()).exists) {
        batch.set(subRef, {
          topicId: topic.id,
          name: sub.name,
          grades: sub.grades ?? topic.grades,
          order: j,
          archived: false,
        })
        pending++
      }
    }
  }
  if (pending) await batch.commit()
  created += pending

  console.log(created ? `Done: ${created} document(s) created.` : 'Nothing to do: everything already exists.')
})

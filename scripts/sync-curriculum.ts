/* Brings the grades of existing topics and subtopics in Firestore in line with src/data/curriculum.ts.
   Only the `grades` field changes; names, order, archived flags and quizzes are left alone.
   Topics or subtopics missing from Firestore are reported (create them with `npm run seed`).

     npm run sync-curriculum            # show what would change
     npm run sync-curriculum -- --write # apply it                                               */

import { CURRICULUM } from '../src/data/curriculum'
import { scriptDb, runScript } from './_firebase'

runScript(async () => {
  const db = scriptDb()
  const write = process.argv.includes('--write')
  const same = (a: unknown, b: number[]) =>
    Array.isArray(a) && a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i])

  const changes: { path: string; from: unknown; to: number[] }[] = []
  const missing: string[] = []
  for (const topic of CURRICULUM) {
    const want = [...topic.grades]
    const ref = db.doc(`topics/${topic.id}`)
    const snap = await ref.get()
    if (!snap.exists) missing.push(ref.path)
    else if (!same(snap.data()?.grades, want)) changes.push({ path: ref.path, from: snap.data()?.grades, to: want })
    for (const sub of topic.subtopics) {
      const subWant = [...(sub.grades ?? topic.grades)]
      const subRef = db.doc(`subtopics/${topic.id}--${sub.id}`)
      const subSnap = await subRef.get()
      if (!subSnap.exists) missing.push(subRef.path)
      else if (!same(subSnap.data()?.grades, subWant)) changes.push({ path: subRef.path, from: subSnap.data()?.grades, to: subWant })
    }
  }

  for (const c of changes) console.log(`${c.path}: ${JSON.stringify(c.from)} → ${JSON.stringify(c.to)}`)
  for (const m of missing) console.log(`missing: ${m} (run npm run seed)`)
  if (!changes.length) return console.log('Grades already match the curriculum.')
  if (!write) return console.log(`\n${changes.length} change(s). Run again with --write to apply.`)

  const batch = db.batch()
  for (const c of changes) batch.update(db.doc(c.path), { grades: c.to })
  await batch.commit()
  console.log(`\nUpdated ${changes.length} document(s).`)
})

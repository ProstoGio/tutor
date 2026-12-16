import type { Metadata } from 'next'
import { AdminQuizList } from '@/components/admin/AdminQuizList'
import { Reveal } from '@/components/motion/Reveal'
import { listAdminQuizzes, readTaxonomy } from '@/lib/server/admin-quizzes'
import { adminPage } from '@/lib/server/session'

export const metadata: Metadata = { title: 'Quizzes' }

export default async function AdminQuizzesPage() {
  await adminPage()
  const [quizzes, taxonomy] = await Promise.all([listAdminQuizzes(), readTaxonomy()])
  return (
    <main id="main" className="app-main">
      <div className="container admin">
        <Reveal className="admin__head">
          <h1 className="admin__title">Quizzes</h1>
          <p className="admin__lede">Published quizzes appear immediately for students of their grade. Open one to edit it.</p>
        </Reveal>
        <AdminQuizList quizzes={quizzes} topicNames={Object.fromEntries(taxonomy.topics.map((t) => [t.id, t.name]))} />
      </div>
    </main>
  )
}

import { getT, titled } from '@/lib/server/prefs'
import { AdminQuizList } from '@/components/admin/AdminQuizList'
import { Reveal } from '@/components/motion/Reveal'
import { listAdminQuizzes, readTaxonomy } from '@/lib/server/admin-quizzes'
import { readQuizOrders } from '@/lib/server/quizzes'
import { adminPage } from '@/lib/server/session'
import '@/components/quizzes/quizzes.css'

export const generateMetadata = () => titled('Quizzes')

export default async function AdminQuizzesPage() {
  await adminPage()
  const t = await getT()
  const [quizzes, taxonomy, orders] = await Promise.all([listAdminQuizzes(), readTaxonomy(), readQuizOrders()])
  return (
    <main id="main" className="app-main">
      <div className="container admin">
        <Reveal className="admin__head">
          <h1 className="admin__title">{t('Quizzes')}</h1>
          <p className="admin__lede">{t('Published quizzes appear immediately for students of their grade. Open one to edit it.')}</p>
        </Reveal>
        <AdminQuizList quizzes={quizzes} taxonomy={taxonomy} orders={orders} />
      </div>
    </main>
  )
}

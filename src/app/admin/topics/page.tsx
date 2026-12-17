import { TopicsManager } from '@/components/admin/TopicsManager'
import { Reveal } from '@/components/motion/Reveal'
import { getT, titled } from '@/lib/server/prefs'
import { adminPage } from '@/lib/server/session'
import { readTopicTree } from '@/lib/server/topics-admin'
import '@/components/quizzes/quizzes.css'

export const generateMetadata = () => titled('Topics')

export default async function TopicsPage() {
  await adminPage()
  const t = await getT()
  const topics = await readTopicTree()
  return (
    <main id="main" className="app-main">
      <div className="container admin">
        <Reveal className="admin__head">
          <h1 className="admin__title">{t('Topics')}</h1>
          <p className="admin__lede">
            {t('The main topics and subtopics quizzes are filed under, and the grades each is taught in. Students of a grade see only its topics.')}
          </p>
        </Reveal>
        <TopicsManager topics={topics} />
      </div>
    </main>
  )
}

import { titled } from '@/lib/server/prefs'
import { notFound } from 'next/navigation'
import { QuizEditor } from '@/components/admin/QuizEditor'
import { readQuizForEditor, readTaxonomy } from '@/lib/server/admin-quizzes'
import { adminPage } from '@/lib/server/session'
import '@/components/admin/quiz-editor.css'
import '@/components/quizzes/quizzes.css'

export const generateMetadata = () => titled('Edit quiz')

export default async function EditQuizPage({ params }: { params: Promise<{ id: string }> }) {
  await adminPage()
  const { id } = await params
  const [loaded, taxonomy] = await Promise.all([readQuizForEditor(id), readTaxonomy()])
  if (!loaded) notFound()
  const { quiz, ...meta } = loaded
  return (
    <main id="main" className="app-main qe-main">
      <QuizEditor key={id} initial={quiz} meta={meta} taxonomy={taxonomy} />
    </main>
  )
}

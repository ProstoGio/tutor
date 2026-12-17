import { titled } from '@/lib/server/prefs'
import { QuizEditor } from '@/components/admin/QuizEditor'
import { emptyQuiz } from '@/lib/quiz-editor'
import { readTaxonomy } from '@/lib/server/admin-quizzes'
import { adminPage } from '@/lib/server/session'
import '@/components/admin/quiz-editor.css'
import '@/components/quizzes/quizzes.css'

export const generateMetadata = () => titled('New quiz')

export default async function NewQuizPage() {
  await adminPage()
  const taxonomy = await readTaxonomy()
  return (
    <main id="main" className="app-main qe-main">
      <QuizEditor
        initial={emptyQuiz()}
        meta={{ id: null, number: null, status: 'draft', version: 0, unpublishedChanges: false, attemptCount: 0 }}
        taxonomy={taxonomy}
      />
    </main>
  )
}

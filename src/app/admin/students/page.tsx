import { getT, titled } from '@/lib/server/prefs'
import { StudentsTable } from '@/components/admin/StudentsTable'
import { Reveal } from '@/components/motion/Reveal'
import { isGrade } from '@/lib/school-year'
import { listStudents } from '@/lib/server/admin'
import { adminPage } from '@/lib/server/session'

export const generateMetadata = () => titled('Students')

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ grade?: string }> }) {
  await adminPage()
  const t = await getT()
  const [students, params] = await Promise.all([listStudents(), searchParams])
  const g = Number(params.grade)
  return (
    <main id="main" className="app-main">
      <div className="container admin">
        <Reveal className="admin__head">
          <h1 className="admin__title">{t('Students')}</h1>
          <p className="admin__lede">{t('Open a student to see their calendar, quizzes, statistics and contact details.')}</p>
        </Reveal>
        <StudentsTable
          initialGrade={params.grade === 'graduated' ? 'graduated' : isGrade(g) ? g : null}
          students={students.map(({ uid, name, surname, email, grade, status, joinedYearId }) => ({ uid, name, surname, email, grade, status, joinedYearId }))}
        />
      </div>
    </main>
  )
}

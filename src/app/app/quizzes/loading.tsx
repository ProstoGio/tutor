import { getT } from '@/lib/server/prefs'
import { Skeleton } from '@/components/ui/State'

export default async function Loading() {
  const t = await getT()
  return (
    <main id="main" className="app-main" aria-busy="true" aria-label={t('Loading quizzes…')}>
      <div className="container skel-profile">
        <Skeleton width="10rem" height="2.5rem" />
        <Skeleton width="18rem" height="1rem" />
        <div className="skel-quizzes">
          <Skeleton width="100%" height="22rem" />
          <Skeleton width="100%" height="22rem" />
        </div>
      </div>
    </main>
  )
}

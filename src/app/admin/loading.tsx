import { getT } from '@/lib/server/prefs'
import { Skeleton } from '@/components/ui/State'

/* Shown instantly while an admin page loads; the header stays because it belongs to the layout. */
export default async function Loading() {
  const t = await getT()
  return (
    <main id="main" className="app-main" aria-busy="true" aria-label={t('Loading…')}>
      <div className="container skel-profile">
        <Skeleton width="12rem" height="2.5rem" />
        <Skeleton width="20rem" height="1rem" />
        <Skeleton width="100%" height="8rem" />
        <Skeleton width="100%" height="16rem" />
      </div>
    </main>
  )
}

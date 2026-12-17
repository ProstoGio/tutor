import { getT } from '@/lib/server/prefs'
import { Skeleton } from '@/components/ui/State'

/* Shown instantly while the profile loads: the same layout as the page, as shimmering blocks.
   The header stays put because it belongs to the layout. */
export default async function Loading() {
  const t = await getT()
  return (
    <main id="main" className="app-main" aria-busy="true" aria-label={t('Loading your profile…')}>
      <div className="container skel-profile">
        <div className="skel-profile__who">
          <div className="skeleton" style={{ width: 82, height: 82, borderRadius: '50%' }} aria-hidden="true" />
          <div className="skel-profile__lines">
            <Skeleton width="min(20rem, 60vw)" height="2.25rem" />
            <Skeleton width="12rem" height="1rem" />
          </div>
        </div>
        <Skeleton width="8rem" height="1.75rem" />
        <Skeleton width="100%" height="12.5rem" />
        <Skeleton width="100%" height="14rem" />
      </div>
    </main>
  )
}

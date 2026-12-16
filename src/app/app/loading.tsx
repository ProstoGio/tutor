import { Skeleton } from '@/components/ui/State'

/* Shown instantly while the student page loads its data: same layout as the page, as shimmering blocks. */
export default function Loading() {
  return (
    <main id="main" className="page-skeleton" aria-busy="true" aria-label="Loading your profile…">
      <div className="page-skeleton__bar">
        <Skeleton width="6.5rem" height="1.75rem" />
        <Skeleton width="6rem" height="2.75rem" />
      </div>
      <Skeleton width="min(22rem, 70%)" height="2.5rem" />
      <div style={{ height: 'var(--s-2)' }} />
      <Skeleton width="14rem" height="1rem" />
      <div className="page-skeleton__row">
        <div className="skeleton" style={{ width: 64, height: 64, borderRadius: '50%' }} aria-hidden="true" />
        <Skeleton width="12rem" height="1rem" />
      </div>
      <Skeleton width="100%" height="3rem" />
    </main>
  )
}

import { Skeleton } from '@/components/ui/State'

export default function Loading() {
  return (
    <main id="main" className="page-skeleton" aria-busy="true" aria-label="Loading the admin page…">
      <div className="page-skeleton__bar">
        <Skeleton width="6.5rem" height="1.75rem" />
        <Skeleton width="6rem" height="2.75rem" />
      </div>
      <Skeleton width="10rem" height="2.5rem" />
      <div style={{ height: 'var(--s-2)' }} />
      <Skeleton width="16rem" height="1rem" />
      <div className="page-skeleton__row">
        {[0, 1].map((i) => (
          <div key={i} style={{ display: 'grid', gap: 'var(--s-2)' }}>
            <Skeleton width="9rem" height="1rem" />
            <Skeleton width="4rem" height="2.25rem" />
          </div>
        ))}
      </div>
    </main>
  )
}

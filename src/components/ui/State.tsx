import { tx } from '../tx'
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

type Tone = 'error' | 'success' | 'info' | 'warning'

const icons = { error: AlertCircle, success: CheckCircle2, info: Info, warning: TriangleAlert }

export function Alert({ tone, children, live }: { tone: Tone; children: ReactNode; live?: boolean }) {
  const Icon = icons[tone]
  return (
    <div className={`alert alert--${tone}`} role={live ? (tone === 'error' ? 'alert' : 'status') : undefined}>
      <Icon size={18} aria-hidden="true" />
      <div>{tx(children)}</div>
    </div>
  )
}

/** Empty and error states: say what happened and what to do next. */
export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="state">
      <div className="state__icon" aria-hidden="true">
        {icon}
      </div>
      <h3 className="state__title">{tx(title)}</h3>
      {children && <p>{tx(children)}</p>}
      {action}
    </div>
  )
}

export function Skeleton({ width = '100%', height = '1rem' }: { width?: string; height?: string }) {
  return <div className="skeleton" style={{ width, height }} aria-hidden="true" />
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1 className="page-head__title">{tx(title)}</h1>
        {description && <p className="page-head__desc">{tx(description)}</p>}
      </div>
      {actions && <div className="page-head__actions">{actions}</div>}
    </header>
  )
}

import type { ReactNode } from 'react'
import { tx } from '../tx'
import { Preferences } from '../app/Preferences'
import { Logo } from '../brand'
import './auth.css'

export function AuthLayout({ title, intro, children, aside }: { title: string; intro?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth__main">
        <div className="auth__top">
          <Logo />
          <Preferences />
        </div>
        <main id="main" className="auth__card">
          <h1 className="auth__title">{tx(title)}</h1>
          {intro && <p className="auth__intro">{tx(intro)}</p>}
          {children}
        </main>
      </div>
      <aside className="auth__aside" aria-hidden="true">
        {aside ?? (
          <div className="auth__formula">
            <p className="serif">Δx = v₀t + ½at²</p>
            <p className="serif">F = ma</p>
            <p className="serif">Q = cmΔT</p>
            <p className="serif">U = IR</p>
            <p className="serif">E = hν</p>
          </div>
        )}
      </aside>
    </div>
  )
}

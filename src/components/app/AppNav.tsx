'use client'
import { useT } from '@/components/LangProvider'
import { motion } from 'motion/react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export interface NavItem {
  href: string
  label: string
}

/** Section links. The current one sits on a glass pill that slides between items. */
export function AppNav({ items }: { items: NavItem[] }) {
  const t = useT()
  const path = usePathname()
  const current = items
    .filter((i) => path === i.href || path.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href
  return (
    <nav className="app-nav" aria-label={t('Main')}>
      {items.map((item) => {
        const active = item.href === current
        return (
          <Link key={item.href} href={item.href} className="app-nav__link" aria-current={active ? 'page' : undefined}>
            {active && (
              <motion.span
                layoutId="app-nav-pill"
                className="app-nav__pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                aria-hidden="true"
              />
            )}
            <span className="app-nav__label">{t(item.label)}</span>
          </Link>
        )
      })}
    </nav>
  )
}

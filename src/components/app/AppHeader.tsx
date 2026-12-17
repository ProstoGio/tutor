import Link from 'next/link'
import type { T } from '@/lib/i18n'
import { SignOutButton } from '../auth/SignOutButton'
import { Logo, StudentAvatar } from '../brand'
import { AppNav, type NavItem } from './AppNav'
import { Preferences } from './Preferences'
import './app.css'

/** The glass bar on every signed-in page: same material as the landing header. */
export function AppHeader({
  home,
  items,
  person,
  avatar = true,
  profileHref = home,
  t,
}: {
  home: string
  items: NavItem[]
  person: string
  avatar?: boolean
  /** Where the picture and name lead: the student's profile. */
  profileHref?: string
  /** The page language's translate function (this is a server component). */
  t: T
}) {
  return (
    <header className="app-header">
      <div className="container app-header__inner">
        <Logo href={home} />
        <AppNav items={items} />
        <div className="app-header__me">
          <Preferences />
          <Link href={profileHref} className={`app-header__person${avatar ? '' : ' app-header__person--text'}`} aria-label={`${person}, ${avatar ? t('open profile') : t('open overview')}`}>
            {avatar && <StudentAvatar size={28} />}
            <span className="app-header__name">{person}</span>
          </Link>
          <SignOutButton compact />
        </div>
      </div>
    </header>
  )
}

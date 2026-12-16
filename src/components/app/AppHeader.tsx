import { SignOutButton } from '../auth/SignOutButton'
import { Logo, StudentAvatar } from '../brand'
import { AppNav, type NavItem } from './AppNav'
import './app.css'

/** The glass bar on every signed-in page: same material as the landing header. */
export function AppHeader({ home, items, person, avatar = true }: { home: string; items: NavItem[]; person: string; avatar?: boolean }) {
  return (
    <header className="app-header">
      <div className="container app-header__inner">
        <Logo href={home} />
        <AppNav items={items} />
        <div className="app-header__me">
          <span className="app-header__person">
            {avatar && <StudentAvatar size={28} />}
            <span className="app-header__name">{person}</span>
          </span>
          <SignOutButton compact />
        </div>
      </div>
    </header>
  )
}

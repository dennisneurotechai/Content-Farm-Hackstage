import { NavLink, Outlet, Link } from 'react-router-dom'
import Logo from './Logo'
import Icon, { type IconName } from './Icon'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useConnection } from '../lib/useConnection'

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: '/avatare', label: 'Avatare', icon: 'user' },
  { to: '/briefuri', label: 'Brief-uri', icon: 'doc' },
  { to: '/clipuri', label: 'Clipuri', icon: 'clip' },
  { to: '/cifre', label: 'Cifre', icon: 'bars' },
]

// Bara de sus pe desktop, bara de jos pe mobil (docs/design/ecrane).
export default function Shell() {
  const { session } = useAuth()
  const { state, detail } = useConnection()
  const email = session?.user.email ?? ''

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/briefuri" className="brand"><Logo size={28} />Content Farm</Link>
        <nav className="nav" aria-label="Navigare">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to}>{n.label}</NavLink>
          ))}
        </nav>
        <div className="spacer" />
        <span className="chip-live" title={detail}>
          <span className={`dot ${state === 'conectat' ? 'on' : state === 'eroare' ? 'err' : ''}`} />
          {state === 'conectat' ? 'Live' : state === 'eroare' ? 'Fără legătură' : 'Se conectează'}
        </span>
        <button type="button" className="user-pill" onClick={() => supabase?.auth.signOut()} title="Ieși din cont">
          <span className="avatar-dot">{(email[0] ?? 'E').toUpperCase()}</span>
          <span className="label-text">Ieși</span>
        </button>
      </header>

      <main className="page fade-in">
        <Outlet />
      </main>

      <nav className="tabbar" aria-label="Navigare">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to}><Icon name={n.icon} size={22} />{n.label}</NavLink>
        ))}
      </nav>
    </div>
  )
}

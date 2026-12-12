import { useEffect, useState } from 'react'
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom'
import { ErrorBoundary, useScrolled } from './Safe'
import Logo from './Logo'
import Icon, { type IconName } from './Icon'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useConnection } from '../lib/useConnection'
import { useNotify, type Note } from '../lib/notify'
import { when } from '../lib/data'

// Meniul, în ordinea muncii (Cristian, 12 dec seara): ce comanzi, ce iese, de unde vin ideile, artiștii, rezultatele.
// Aceleași intrări sus pe desktop și jos pe telefon; fără „Mai mult” și fără dubluri în meniul contului.
// `also`: paginile care țin de o intrare (pagina emisiunii ține de Clipuri, scurtmetrajul de Brief-uri, documentarea de Trenduri).
type NavItem = { to: string; label: string; icon: IconName; also?: string[] }
const NAV: NavItem[] = [
  { to: '/briefuri', label: 'Brief-uri', icon: 'doc', also: ['/scurtmetraj'] },
  { to: '/clipuri', label: 'Clipuri', icon: 'clip', also: ['/clipping'] },
  { to: '/trenduri', label: 'Trenduri', icon: 'trend', also: ['/documentare'] },
  { to: '/avatare', label: 'Avatare', icon: 'user' },
  { to: '/cifre', label: 'Cifre', icon: 'bars' },
]
// Butonul „+ Creează”: cele trei feluri de a porni producția, într-un singur loc (înlocuiesc intrările Clipping și Scurtmetraj din meniu).
const CREATE: { to: string; label: string; hint: string }[] = [
  { to: '/briefuri/nou', label: 'Clip dintr-o idee', hint: 'Scrii ideea, sistemul face clipul' },
  { to: '/clipping', label: 'Clipuri dintr-o emisiune', hint: 'Un link sau un fișier, momentele bune tăiate vertical' },
  { to: '/scurtmetraj', label: 'Scurtmetraj', hint: 'O poveste mai lungă, împărțită în scene' },
]
// Intrarea e activă pe pagina ei și pe paginile care țin de ea.
const isOn = (n: NavItem, path: string) => [n.to, ...(n.also ?? [])].some((p) => path === p || path.startsWith(p + '/'))

const NOTE_ICON: Record<Note['tone'], IconName> = { blue: 'clip', green: 'check', red: 'warn', gray: 'user', amber: 'warn' }

// Bara de sus pe desktop, bara de jos pe mobil, notificările și meniul contului (docs/design/ecrane).
export default function Shell() {
  const { session } = useAuth()
  const { state, detail } = useConnection()
  const { notes, unread, markRead, toasts, dismiss } = useNotify()
  const [open, setOpen] = useState<'notes' | 'menu' | 'create' | null>(null)
  const nav = useNavigate()
  const loc = useLocation()
  // Butonul de back (feedback 17:22, punctul 2): pe orice pagină de detaliu; înapoi în istoric dacă venim din aplicație, altfel la părinte.
  const segs = loc.pathname.split('/').filter(Boolean)
  const parent = segs.length > 1 ? '/' + segs.slice(0, segs[segs.length - 1] === 'detalii' ? -1 : 1).join('/') : null
  const goBack = () => { if ((window.history.state as { idx?: number } | null)?.idx) nav(-1); else if (parent) nav(parent) }
  const scrolled = useScrolled()
  // Cifre apare în meniu doar când avem postări publicate (altfel e o pagină goală)
  const [hasPosts, setHasPosts] = useState(false)
  useEffect(() => {
    if (!supabase || !session) return
    supabase.from('posts').select('id', { count: 'exact', head: true }).then(({ count }) => setHasPosts((count ?? 0) > 0))
  }, [session])
  const menu = NAV.filter((n) => n.to !== '/cifre' || hasPosts || loc.pathname.startsWith('/cifre'))
  const email = session?.user.email ?? ''

  const go = (to: string) => { setOpen(null); nav(to) }
  const toggleNotes = () => { if (open === 'notes') { setOpen(null); markRead() } else setOpen('notes') }

  return (
    <div className="shell">
      <header className={`topbar${scrolled ? ' scrolled' : ''}`} style={open ? { zIndex: 42 } : undefined}>
        {parent && <button type="button" className="back-btn" aria-label="Înapoi" onClick={goBack}><Icon name="back" size={20} /></button>}
        <Link to="/briefuri" className={`brand${parent ? ' with-back' : ''}`}><Logo size={28} /><span className="brand-text">Content Farm</span></Link>
        <nav className="nav" aria-label="Navigare">
          {menu.map((n) => <NavLink key={n.to} to={n.to} className={() => (isOn(n, loc.pathname) ? 'active' : '')}>{n.label}</NavLink>)}
        </nav>
        <div className="spacer" />
        {/* „+ Creează”: pe desktop buton cu text, pe telefon cerc cu „+” */}
        <div style={{ position: 'relative', zIndex: open === 'create' ? 41 : undefined }}>
          <button type="button" className="btn btn-primary create-btn" aria-haspopup="menu" aria-expanded={open === 'create'} aria-label="Creează" onClick={() => setOpen(open === 'create' ? null : 'create')}>
            <Icon name="plus" size={18} /><span className="create-text">Creează</span>
          </button>
          {open === 'create' && (
            <div className="menu" role="menu" style={{ right: 0, width: 320 }}>
              {CREATE.map((c) => (
                <button key={c.to} type="button" role="menuitem" className="menu-item" onClick={() => go(c.to)}>
                  <span style={{ display: 'block', fontWeight: 600 }}>{c.label}</span>
                  <span className="muted" style={{ display: 'block', fontSize: 13, marginTop: 2 }}>{c.hint}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <span className="chip-live" title={detail}>
          <span className={`dot ${state === 'conectat' ? 'on' : state === 'eroare' ? 'err' : ''}`} />
          {state === 'conectat' ? 'Live' : state === 'eroare' ? 'Fără legătură' : 'Se conectează'}
        </span>
        <div style={{ position: 'relative', zIndex: open === 'notes' ? 41 : undefined }}>
          <button type="button" className="icon-btn" aria-label="Notificări" onClick={toggleNotes}>
            <Icon name="bell" />
            {unread > 0 && <span className="badge">{unread > 9 ? '9+' : unread}</span>}
          </button>
          {open === 'notes' && (
            <div className="menu notes-panel" role="dialog" aria-label="Notificări">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 8px 10px' }}>
                <h2 style={{ flexGrow: 1 }}>Notificări</h2>
                <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '6px 12px', fontSize: 13 }} onClick={markRead}>Marchează citite</button>
              </div>
              {notes.length === 0 && <p className="muted small" style={{ padding: '8px 12px 14px' }}>Nimic nou în ultimele două zile.</p>}
              <div className="notes-list">
                {notes.map((n) => (
                  <button key={n.id} type="button" className="note" onClick={() => { go(n.to); markRead() }}>
                    <span className={`note-ic pill-${n.tone}`}><Icon name={NOTE_ICON[n.tone]} size={18} /></span>
                    <span style={{ flexGrow: 1, minWidth: 0, textAlign: 'left' }}>
                      <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{n.title}</span>
                      <span className="ellipsis" style={{ display: 'block', fontSize: 13, color: 'var(--text-2)', marginTop: 2 }}>{n.text}</span>
                      <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{when(n.at)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div style={{ position: 'relative', zIndex: open === 'menu' ? 41 : undefined }}>
          <button type="button" className="profile-btn" aria-label="Contul tău" onClick={() => setOpen(open === 'menu' ? null : 'menu')} aria-haspopup="menu">
            {(email[0] ?? 'E').toUpperCase()}
          </button>
          {open === 'menu' && (
            <div className="menu" role="menu" style={{ right: 0, width: 260 }}>
              <div style={{ padding: '8px 12px 10px' }}>
                <div className="ellipsis" style={{ fontSize: 15, fontWeight: 600 }}>{email}</div>
                <div className="muted" style={{ fontSize: 12 }}>Echipa Content Farm</div>
              </div>
              <button type="button" role="menuitem" className="menu-item" onClick={() => go('/setari')}>Setări</button>
              <button type="button" role="menuitem" className="menu-item" onClick={() => go('/joburi')}>Toate joburile</button>
              <button type="button" role="menuitem" className="menu-item" onClick={() => go('/documentare')}>Documentare</button>
              <div style={{ height: 1, background: 'var(--line)', margin: '6px 10px' }} />
              <button type="button" role="menuitem" className="menu-item" style={{ color: '#b3361f', fontWeight: 600 }} onClick={() => supabase?.auth.signOut()}>Ieși din cont</button>
            </div>
          )}
        </div>
      </header>

      {open && <div className="menu-back" onClick={() => { if (open === 'notes') markRead(); setOpen(null) }} />}

      <main className="page fade-in">
        <ErrorBoundary key={loc.pathname}><Outlet /></ErrorBoundary>
      </main>

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.key} className="toast">
            <span className={`note-ic pill-${t.tone}`} style={{ width: 32, height: 32 }}><Icon name={NOTE_ICON[t.tone]} size={16} /></span>
            <button type="button" style={{ border: 0, background: 'transparent', cursor: 'pointer', flexGrow: 1, minWidth: 0, textAlign: 'left', padding: 0 }} onClick={() => { dismiss(t.key); nav(t.to) }}>
              <span style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{t.title}</span>
              <span className="ellipsis" style={{ display: 'block', fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>{t.text}</span>
            </button>
            <button type="button" className="icon-btn" style={{ width: 28, height: 28, boxShadow: 'none', background: 'rgba(7,11,30,0.06)' }} aria-label="Închide" onClick={() => dismiss(t.key)}><Icon name="close" size={14} /></button>
          </div>
        ))}
      </div>

      <nav className="tabbar" aria-label="Navigare">
        {menu.map((n) => <NavLink key={n.to} to={n.to} className={() => (isOn(n, loc.pathname) ? 'active' : '')}><Icon name={n.icon} size={22} />{n.label}</NavLink>)}
      </nav>
    </div>
  )
}

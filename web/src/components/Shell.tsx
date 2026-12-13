import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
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
  { to: '/avatare', label: 'Avatare', icon: 'user', also: ['/recuzita'] },   // primul: cu avatarul începe totul (Cristian, 13 dec)
  { to: '/briefuri', label: 'Brief-uri', icon: 'doc', also: ['/scurtmetraj'] },
  { to: '/clipuri', label: 'Clipuri', icon: 'clip', also: ['/clipping'] },
  { to: '/trenduri', label: 'Trenduri', icon: 'trend', also: ['/documentare'] },
  { to: '/cifre', label: 'Cifre', icon: 'bars' },
]
// Butonul „+ Creează”: felurile de a porni producția, într-un singur loc. Scurtmetrajul scos din meniu (Cristian, 13 dec);
// pagina /scurtmetraj rămâne, doar că nu mai e oferită de aici.
// Fiecare intrare: iconița, numele și o descriere scurtă (încape pe un rând în meniul de 340 px)
const CREATE: { to: string; label: string; hint: string; icon: IconName }[] = [
  { to: '/briefuri/nou', label: 'Clip dintr-o idee', hint: 'Scrii ideea, sistemul face clipul', icon: 'sparkle' },
  { to: '/clipping', label: 'Clipuri dintr-o emisiune', hint: 'Momentele bune, tăiate vertical', icon: 'scissors' },
  { to: '/avatare/nou', label: 'Avatar nou', hint: 'Un artist sau un personaj, din poze', icon: 'user-plus' },
  { to: '/recuzita', label: 'Obiect de recuzită', hint: 'Poza lui devine referința exactă', icon: 'image' },
]
// Pagina de pornire: prima intrare din meniu (și ținta logoului și a rutelor necunoscute, în App.tsx)
export const HOME = NAV[0].to
// Numele paginii-părinte, pentru legătura „‹ Înapoi” de deasupra titlului (paginile de detaliu)
const PARENT_LABEL: Record<string, string> = { '/briefuri': 'Brief-uri', '/clipuri': 'Clipuri', '/avatare': 'Avatare', '/joburi': 'Joburi', '/trenduri': 'Trenduri' }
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
  // Înapoi (feedback 17:22; mutat în pagină de Cristian, 12 dec 23:55): pe orice pagină de detaliu, legătura „‹ <părinte>” de deasupra titlului;
  // înapoi în istoric dacă venim din aplicație, altfel la părinte.
  const segs = loc.pathname.split('/').filter(Boolean)
  const parent = segs.length > 1 ? '/' + segs.slice(0, segs[segs.length - 1] === 'detalii' ? -1 : 1).join('/') : null
  const goBack = () => { if ((window.history.state as { idx?: number } | null)?.idx) nav(-1); else if (parent) nav(parent) }
  const scrolled = useScrolled()
  // QA mobil 13 dec: pe telefon se derulează `main.page`, nu fereastra, deci la fiecare pagină nouă derularea
  // revine sus înainte de desenare (altfel pagina nouă se deschidea la jumătate, unde rămăsese cea veche)
  const mainRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => { mainRef.current?.scrollTo(0, 0); window.scrollTo(0, 0) }, [loc.pathname])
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
        {/* Conținutul barei stă în același container ca pagina (1200 px), ca logoul să fie deasupra titlului */}
        <div className="topbar-inner">
        <Link to={HOME} className="brand"><Logo size={28} /><span className="brand-text">Content Farm</span></Link>
        <nav className="nav" aria-label="Navigare">
          {menu.map((n) => <NavLink key={n.to} to={n.to} className={() => (isOn(n, loc.pathname) ? 'active' : '')}>{n.label}</NavLink>)}
        </nav>
        <div className="spacer" />
        {/* „+ Creează”: pe desktop buton cu text, pe telefon cerc cu „+” */}
        <div style={{ position: 'relative', zIndex: open === 'create' ? 41 : undefined }}>
          <button type="button" className="btn btn-secondary create-btn" aria-haspopup="menu" aria-expanded={open === 'create'} aria-label="Creează" onClick={() => setOpen(open === 'create' ? null : 'create')}>
            <Icon name="plus" size={18} /><span className="create-text">Creează</span>
          </button>
          {open === 'create' && (
            <div className="menu create-menu" role="menu" style={{ right: 0, width: 340 }}>
              {CREATE.map((c) => (
                <button key={c.to} type="button" role="menuitem" className="menu-item create-item" onClick={() => go(c.to)}>
                  <span className="create-ico"><Icon name={c.icon} size={18} /></span>
                  <span className="create-body"><b>{c.label}</b><small>{c.hint}</small></span>
                </button>
              ))}
            </div>
          )}
        </div>
        {/* Starea legăturii apare doar când e o problemă */}
        {state !== 'conectat' && (
          <span className="chip-live" title={detail}>
            <span className={`dot ${state === 'eroare' ? 'err' : ''}`} />
            {state === 'eroare' ? 'Fără legătură' : 'Se conectează'}
          </span>
        )}
        <div style={{ position: 'relative', zIndex: open === 'notes' ? 41 : undefined }}>
          <button type="button" className="icon-btn" aria-label="Notificări" onClick={toggleNotes}>
            <Icon name="bell" />
            {unread > 0 && <span className="badge">{unread > 9 ? '9+' : unread}</span>}
          </button>
          {open === 'notes' && (
            <div className="menu notes-panel" role="dialog" aria-label="Notificări">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 8px 10px' }}>
                <h2 style={{ flexGrow: 1 }}>Notificări</h2>
                <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '6px 12px', fontSize: 13 }} onClick={markRead}><Icon name="check-all" size={16} />Marchează citite</button>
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
              <button type="button" role="menuitem" className="menu-item" onClick={() => go('/setari')}><Icon name="gear" size={16} />Setări</button>
              <button type="button" role="menuitem" className="menu-item" onClick={() => go('/joburi')}><Icon name="list" size={16} />Toate joburile</button>
              <button type="button" role="menuitem" className="menu-item" onClick={() => go('/documentare')}><Icon name="search" size={16} />Documentare</button>
              <div style={{ height: 1, background: 'var(--line)', margin: '6px 10px' }} />
              <button type="button" role="menuitem" className="menu-item" style={{ color: '#b3361f', fontWeight: 600 }} onClick={() => supabase?.auth.signOut()}><Icon name="logout" size={16} />Ieși din cont</button>
            </div>
          )}
        </div>
        </div>
      </header>

      {open && <div className="menu-back" onClick={() => { if (open === 'notes') markRead(); setOpen(null) }} />}

      <main className="page" ref={mainRef}>
        {parent && <button type="button" className="crumb" onClick={goBack}><Icon name="back" size={16} />{PARENT_LABEL[parent] ?? (parent.startsWith('/briefuri/') ? 'Brief-ul' : 'Înapoi')}</button>}
        {/* Apariția paginii noi: doar conținutul, din CSS (.route-in), fără ViewTransition: pe telefon aceea stingea și
            barele fixe și se bloca uneori („ViewTransition timed out”, QA mobil 13 dec). Suspense: paginile din lazyPage, de obicei deja descărcate */}
        <div className="route-in" key={loc.pathname}><ErrorBoundary><Suspense fallback={null}><Outlet /></Suspense></ErrorBoundary></div>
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
        {/* Fila pe care ești deja: te duce sus pe pagină (ca pe iPhone), în loc să nu facă nimic */}
        {menu.map((n) => <NavLink key={n.to} to={n.to} className={() => (isOn(n, loc.pathname) ? 'active' : '')}
          onClick={(e) => { if (loc.pathname === n.to) { e.preventDefault(); mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' }) } }}><Icon name={n.icon} size={22} />{n.label}</NavLink>)}
      </nav>
    </div>
  )
}

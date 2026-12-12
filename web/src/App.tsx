import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import Placeholder from './pages/Placeholder'
import { useConnection } from './lib/useConnection'

const NAV = [
  { to: '/avatare', label: 'Avatare' },
  { to: '/briefuri', label: 'Brief-uri' },
  { to: '/clipuri', label: 'Clipuri' },
  { to: '/cifre', label: 'Cifre' },
]

const CONN_LABEL = {
  'lipsa-config': 'Supabase neconfigurat',
  verific: 'Se verifică legătura',
  conectat: 'Conectat la Supabase',
  eroare: 'Eroare Supabase',
} as const

const WAIT = 'Ecranul se construiește după aprobarea designului.'

export default function App() {
  const { state, detail } = useConnection()

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">Content Farm</span>
        <nav className="nav">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} className="nav-pill">
              {item.label}
            </NavLink>
          ))}
        </nav>
        <span className={`conn conn-${state}`} title={detail}>
          <span className="dot" />
          {CONN_LABEL[state]}
        </span>
      </header>

      <main>
        <Routes>
          <Route path="/" element={<Navigate to="/clipuri" replace />} />
          <Route path="/avatare" element={<Placeholder title="Avatare" note={WAIT} />} />
          <Route path="/briefuri" element={<Placeholder title="Brief-uri" note={WAIT} />} />
          <Route path="/clipuri" element={<Placeholder title="Clipuri" note={WAIT} />} />
          <Route path="/cifre" element={<Placeholder title="Cifre" note={WAIT} />} />
          <Route path="*" element={<Navigate to="/clipuri" replace />} />
        </Routes>
      </main>

      <footer className="footer muted">Conținut generat cu AI, etichetat la publicare.</footer>
    </div>
  )
}

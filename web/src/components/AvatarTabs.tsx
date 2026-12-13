// Filele secțiunii Avatare: Avatare | Recuzită (același tipar ca Trenduri | Documentare). Folosite de Avatare.tsx și Recuzita.tsx.
import { NavLink } from 'react-router-dom'

export default function AvatarTabs() {
  return <nav className="tabs" aria-label="Secțiunea Avatare"><NavLink to="/avatare" end>Avatare</NavLink><NavLink to="/recuzita" end>Recuzită</NavLink></nav>
}

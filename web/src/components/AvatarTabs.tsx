// Filele secțiunii Avatare: Avatare | Recuzită (același tipar ca Trenduri | Documentare). Folosite de Avatare.tsx și Recuzita.tsx.
import { NavLink } from 'react-router-dom'
import Icon from './Icon'

export default function AvatarTabs() {
  return <nav className="tabs" aria-label="Secțiunea Avatare"><NavLink to="/avatare" end><Icon name="user" size={16} />Avatare</NavLink><NavLink to="/recuzita" end><Icon name="image" size={16} />Recuzită</NavLink></nav>
}

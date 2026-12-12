import type { ReactNode } from 'react'
import Icon from './Icon'

// Bara unică de sub antet (docs/17-interfata.md, regula 3): căutarea în stânga, filtrele în dreapta, pe un singur rând.
// Pe telefon: căutarea ocupă rândul, filtrele intră într-un buton „Filtre” (FilterBar face asta singur).
// Folosită de paginile-listă (Brief-uri, Clipuri, Trenduri, Avatare, Joburi).
export default function Toolbar({ search, onSearch, placeholder, children }: {
  search?: string                       // textul căutat; fără el, bara n-are căutare
  onSearch?: (v: string) => void
  placeholder?: string                  // ce se poate căuta, scurt
  children?: ReactNode                  // filtrele (FilterBar, meniuri)
}) {
  return (
    <div className="toolbar">
      {onSearch && (
        <label className="search compact">
          <Icon name="search" size={16} />
          <input type="search" aria-label={placeholder ?? 'Caută'} placeholder={placeholder ?? 'Caută'} value={search ?? ''} onChange={(e) => onSearch(e.target.value)} />
        </label>
      )}
      {children && <div className="toolbar-filters">{children}</div>}
    </div>
  )
}

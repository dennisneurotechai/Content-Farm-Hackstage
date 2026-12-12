import type { ReactNode } from 'react'

// Antetul unic al oricărei pagini (docs/17-interfata.md, regula 2): titlul, o propoziție de context (doar pe desktop),
// eventual filele secțiunii și acțiunile obiectului din pagină (aprobă, pornește). Fără butoane de creare: crearea e doar în „+ Creează”.
// Folosit de toate paginile din web/src/pages.
export default function PageHeader({ title, subtitle, tabs, actions, meta }: {
  title: ReactNode            // titlul paginii (h1)
  subtitle?: ReactNode        // o singură propoziție, ascunsă pe telefon
  tabs?: ReactNode            // filele secțiunii (ex. Trenduri | Documentare), sub titlu pe telefon
  actions?: ReactNode         // cel mult două butoane; principalul ultimul, în dreapta
  meta?: ReactNode            // rândul mic de sub titlu (stare, dată), vizibil și pe telefon
}) {
  return (
    <header className="page-header">
      <div className="page-header-main">
        <h1>{title}</h1>
        {meta && <div className="page-header-meta">{meta}</div>}
        {subtitle && <p className="page-header-sub">{subtitle}</p>}
      </div>
      {(tabs || actions) && (
        <div className="page-header-side">
          {tabs}
          {actions && <div className="page-header-actions">{actions}</div>}
        </div>
      )}
    </header>
  )
}

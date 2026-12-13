// Paginarea listelor (Cristian, 13 dec: „ar trebui să avem și paginări”): totalul, numerele paginilor și Înapoi / Înainte.
// Folosită de Joburi (paginare pe server), Clipuri, pagina emisiunii și Brief-uri (paginare în pagină, cu paged()).
// Nu citește și nu scrie date; afișează doar și cere pagina nouă prin onPage. Stilurile: .pager în index.css.
import Icon from './Icon'

/** Felia paginii `page` (de la 0) din `items`, câte `size` pe pagină; pagina se strânge la ultima existentă. */
export function paged<T>(items: T[], page: number, size: number): { rows: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / size))
  const p = Math.min(Math.max(0, page), pages - 1)
  return { rows: items.slice(p * size, p * size + size), page: p, pages }
}

// Numerele afișate: prima, ultima și vecinele paginii curente; golurile devin „…” (null).
function numbers(page: number, pages: number): (number | null)[] {
  const keep = new Set([0, pages - 1, page - 1, page, page + 1].filter((n) => n >= 0 && n < pages))
  const out: (number | null)[] = []
  ;[...keep].sort((a, b) => a - b).forEach((n, i, a) => { if (i && n - a[i - 1] > 1) out.push(null); out.push(n) })
  return out
}

// page: pagina curentă (de la 0); pages: câte sunt; total + unit: textul din stânga („42 momente”); onPage: cere altă pagină.
// Cu o singură pagină nu desenează nimic.
export default function Pager({ page, pages, total, unit, onPage }: { page: number; pages: number; total: number; unit: string; onPage: (p: number) => void }) {
  if (pages <= 1) return null
  return (
    <nav className="pager" aria-label="Paginile listei">
      <span className="pager-info">{total} {unit} · pagina {page + 1} din {pages}</span>
      <button type="button" className="btn btn-secondary btn-sm" disabled={page === 0} onClick={() => onPage(page - 1)}><Icon name="back" size={16} /><span className="pager-word">Înapoi</span></button>
      <span className="pager-nums">
        {numbers(page, pages).map((n, i) => n == null ? <span key={`g${i}`} className="pager-gap">…</span> : (
          <button key={n} type="button" className={`pager-num${n === page ? ' on' : ''}`} aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)}>{n + 1}</button>
        ))}
      </span>
      <button type="button" className="btn btn-secondary btn-sm" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}><span className="pager-word">Înainte</span><Icon name="arrow" size={16} /></button>
    </nav>
  )
}

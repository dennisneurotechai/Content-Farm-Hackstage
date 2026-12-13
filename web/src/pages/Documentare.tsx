// Pagina Documentare (fila a doua a secțiunii Trenduri, ruta /documentare; docs/17-interfata.md, docs/design/ecrane/Documentare.dc.html).
// Citește fișele din `research_sheets` și formatele din `trends`; scrie doar aprobarea unei fișe (research_sheets.status, approved_by).
// Așezarea: PageHeader (titlu, numărul de fișe, filele Trenduri | Documentare, „Aprobă fișa”), apoi lista de fișe (coloana de 280 px)
// lângă fișa deschisă, apoi grila „Formatele de trend”. Stilurile grupului: web/src/styles/trenduri.css.
import { Link, NavLink } from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { when } from '../lib/data'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import '../styles/trenduri.css'

type Element = { element?: string; use?: string; avoid?: string; source?: string }
type Sheet = { id: string; theme: string; elements: Element[]; status: string; approved_by: string | null; created_at: string }
type Trend = { id: string; name: string; structure: unknown; hook: string | null; sound_cue: string | null; source_url: string | null }
const LIMIT = 20               // câte fișe și câte formate aducem
const elementsOf = (s: Sheet) => (Array.isArray(s.elements) ? s.elements : [])

// Documentare: fișele de referințe pe temă (cu aprobare) și formatele de trend salvate de radar.
export default function Documentare() {
  const { session } = useAuth()
  const [sheets, setSheets] = useState<Sheet[] | null>(null)
  const [trends, setTrends] = useState<Trend[] | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  // Fișele și formatele, cele mai noi întâi; prima fișă se deschide singură
  const load = useCallback(async () => {
    if (!supabase) return
    const [s, t] = await Promise.all([
      supabase.from('research_sheets').select('*').order('created_at', { ascending: false }).limit(LIMIT),
      supabase.from('trends').select('*').order('created_at', { ascending: false }).limit(LIMIT),
    ])
    const list = (s.data as Sheet[]) ?? []
    setSheets(list)
    setTrends((t.data as Trend[]) ?? [])
    setOpen((o) => o ?? list[0]?.id ?? null)
  }, [])

  useEffect(() => { load() }, [load])

  // „Aprobă fișa”: marchează fișa aprobată, cu cine a aprobat-o
  async function approve(s: Sheet) {
    if (!supabase) return
    await supabase.from('research_sheets').update({ status: 'approved', approved_by: session?.user.email ?? 'echipa' }).eq('id', s.id)
    load()
  }

  const sheet = sheets?.find((s) => s.id === open)
  const approved = sheet?.status === 'approved'

  return (
    <>
      <PageHeader
        title="Documentare"
        subtitle="Fișa de referințe pe temă: ce recunoaște publicul, cum îl folosim, ce nu atingem."
        meta={sheets === null ? ' ' : sheets.length ? `${sheets.length} ${sheets.length === 1 ? 'fișă' : 'fișe'} · ultima ${when(sheets[0].created_at)}` : 'Nicio fișă încă'}
        tabs={<nav className="tabs" aria-label="Secțiunea Trenduri"><NavLink to="/trenduri" end>Trenduri</NavLink><NavLink to="/documentare" end>Documentare</NavLink></nav>}
        actions={sheet && !approved ? <button type="button" className="btn btn-primary btn-sm tr-scan" onClick={() => approve(sheet)}><Icon name="check" size={16} />Aprobă fișa</button> : undefined}
      />

      {sheets === null ? (
        <div className="card tr-doc-empty"><div className="skeleton shimmer tr-skeleton-sm" /></div>
      ) : !sheet ? (
        <section className="card empty tr-doc-empty">
          <span className="bubble"><Icon name="doc" size={30} /></span>
          <h2 className="tr-empty-title">Nicio fișă de documentare încă</h2>
          <p className="muted">Când pornești un brief, sistemul scrie fișa de referințe pentru tema lui. O găsești aici, gata de aprobat.</p>
          <Link to="/briefuri" className="btn btn-primary btn-sm"><Icon name="doc" size={16} />Vezi brief-urile</Link>
        </section>
      ) : (
        <div className={`tr-doc${sheets.length > 1 ? '' : ' single'}`}>
          {/* Lista de fișe, doar când sunt mai multe: coloana laterală pe desktop, sub fișă pe telefon */}
          {sheets.length > 1 && (
            <nav className="card tr-sheets" aria-label="Fișele de documentare">
              <span className="tr-label">Fișele</span>
              {sheets.map((s) => (
                <button key={s.id} type="button" className={`tr-sheet-btn${s.id === open ? ' on' : ''}`} aria-current={s.id === open} onClick={() => setOpen(s.id)}>
                  <span className="one-line tr-grow">{s.theme}</span>
                  {s.status === 'approved' && <Icon name="check" size={16} />}
                </button>
              ))}
            </nav>
          )}

          {/* Fișa deschisă: tabel pe desktop, listă pe telefon */}
          <section className="card tr-sheet" aria-labelledby="tr-sheet-title">
            <div className="tr-sheet-head">
              <h2 id="tr-sheet-title">{sheet.theme}</h2>
              <span className={`pill ${approved ? 'pill-green' : 'pill-amber'}`}>{approved ? 'Aprobată' : 'De aprobat'}</span>
              <span className="pill pill-gray">{elementsOf(sheet).length} elemente</span>
              <span className="muted small">{when(sheet.created_at)}</span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col" style={{ width: '26%' }}>Ce recunoaște publicul</th><th scope="col" style={{ width: '26%' }}>Cum îl folosim</th><th scope="col" style={{ width: '28%' }}>Ce nu atingem</th><th scope="col" style={{ width: '20%' }}>Sursa</th></tr></thead>
                <tbody>
                  {elementsOf(sheet).map((e, i) => (
                    <tr key={i}><th scope="row">{e.element}</th><td>{e.use}</td><td className="tr-avoid">{e.avoid}</td><td className="muted">{e.source}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="tr-elements">
              {elementsOf(sheet).map((e, i) => (
                <li key={i}>
                  <b>{e.element}</b>
                  {e.use && <span><span className="tr-label">Cum îl folosim</span>{e.use}</span>}
                  {e.avoid && <span className="tr-avoid"><span className="tr-label">Ce nu atingem</span>{e.avoid}</span>}
                  {e.source && <span className="muted small">{e.source}</span>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* Formatele de trend salvate de radar: carduri egale, sursa lipită jos */}
      <section aria-labelledby="tr-formats-title">
        <div className="tr-section-head">
          <h2 id="tr-formats-title">Formatele de trend</h2>
          {trends && trends.length > 0 && <span className="tr-section-count">{trends.length}</span>}
        </div>
        {trends === null ? (
          <div className="tr-grid">{[0, 1, 2].map((i) => <div key={i} className="skeleton shimmer tr-skeleton-sm" />)}</div>
        ) : trends.length === 0 ? (
          <section className="card empty">
            <span className="bubble"><Icon name="trend" size={30} /></span>
            <h2 className="tr-empty-title">Niciun format salvat încă</h2>
            <p className="muted">Formatele le aduce radarul viral, din pagina Trenduri.</p>
          </section>
        ) : (
          <div className="tr-grid">
            {trends.map((t) => {
              const meta = [t.hook ? `Hook: ${t.hook}` : null, t.sound_cue ? `Sunet: ${t.sound_cue}` : null].filter(Boolean).join(' · ')
              return (
                <article key={t.id} className="card tr-format">
                  <h3 className="tr-format-title">{t.name}</h3>
                  {typeof t.structure === 'string' && <p className="tr-format-text">{t.structure}</p>}
                  {meta && <p className="tr-format-meta">{meta}</p>}
                  <div className="tr-format-foot">
                    {t.source_url ? <a href={t.source_url} target="_blank" rel="noreferrer">Vezi sursa</a> : <span>Fără sursă</span>}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </>
  )
}

import { NavLink } from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { when } from '../lib/data'
import FilterBar from '../components/FilterBar'

type Element = { element?: string; use?: string; avoid?: string; source?: string }
type Sheet = { id: string; theme: string; elements: Element[]; status: string; approved_by: string | null; created_at: string }
type Trend = { id: string; name: string; structure: unknown; hook: string | null; sound_cue: string | null; source_url: string | null }

// Documentare și trend (docs/design/ecrane/Documentare.dc.html): fișele din research_sheets, cu aprobare, și formatele din trends.
export default function Documentare() {
  const { session } = useAuth()
  const [sheets, setSheets] = useState<Sheet[] | null>(null)
  const [trends, setTrends] = useState<Trend[]>([])
  const [open, setOpen] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase) return
    const [s, t] = await Promise.all([
      supabase.from('research_sheets').select('*').order('created_at', { ascending: false }).limit(20),
      supabase.from('trends').select('*').order('created_at', { ascending: false }).limit(20),
    ])
    const list = (s.data as Sheet[]) ?? []
    setSheets(list)
    setTrends((t.data as Trend[]) ?? [])
    setOpen((o) => o ?? list[0]?.id ?? null)
  }, [])

  useEffect(() => { load() }, [load])

  async function approve(s: Sheet) {
    if (!supabase) return
    await supabase.from('research_sheets').update({ status: 'approved', approved_by: session?.user.email ?? 'echipa' }).eq('id', s.id)
    load()
  }

  const sheet = sheets?.find((s) => s.id === open)

  return (
    <>
      {/* Documentarea ține de Trenduri: două file ale aceleiași intrări din meniu */}
      <div className="seg" style={{ marginBottom: 20 }}><NavLink to="/trenduri" end>Trenduri</NavLink><NavLink to="/documentare" end>Documentare</NavLink></div>
      <div className="title-row">
        <div>
          <h1>Documentare și trend</h1>
          <p>Fișa de referințe pe temă: ce recunoaște publicul, cum îl folosim, ce nu atingem. Apoi formatele care merg acum.</p>
        </div>
        <div className="title-actions">
          {sheet && sheet.status !== 'approved' && <button type="button" className="btn btn-primary" onClick={() => approve(sheet)}>Aprobă fișa</button>}
          {sheet?.status === 'approved' && <span className="pill pill-green" style={{ fontSize: 14, padding: '8px 14px' }}>Aprobată</span>}
        </div>
      </div>

      {sheets && sheets.length > 1 && open && (
        <FilterBar value={open} onChange={setOpen} options={sheets.slice(0, 8).map((s) => [s.id, s.theme] as [string, string])} />
      )}

      {sheets === null ? (
        <div className="card"><div className="skeleton" style={{ height: 180 }} /></div>
      ) : !sheet ? (
        <section className="card empty" style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 20 }}>Nicio fișă de documentare încă</h2>
          <p className="muted">Fișele le scrie creierul (C3) pentru tema unui brief; apar aici, de aprobat.</p>
        </section>
      ) : (
        <section className="card" style={{ padding: '20px 8px 8px', marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px 10px' }}>
            <h2 style={{ flexGrow: 1 }}>Fișa: {sheet.theme}</h2>
            <span className="pill pill-gray">{(Array.isArray(sheet.elements) ? sheet.elements : []).length} elemente</span>
            <span className="muted small">{when(sheet.created_at)}</span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col" style={{ width: '26%' }}>Ce recunoaște publicul</th><th scope="col" style={{ width: '26%' }}>Cum îl folosim</th><th scope="col" style={{ width: '28%' }}>Ce nu atingem</th><th scope="col" style={{ width: '20%' }}>Sursa</th></tr></thead>
              <tbody>
                {(Array.isArray(sheet.elements) ? sheet.elements : []).map((e, i) => (
                  <tr key={i}><th scope="row">{e.element}</th><td>{e.use}</td><td style={{ color: '#b3361f' }}>{e.avoid}</td><td className="muted">{e.source}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <h2 style={{ margin: '0 4px 12px' }}>Formatele de trend</h2>
      {trends.length === 0 ? (
        <section className="card tight"><p className="muted">Niciun format salvat încă. Le adaugă radarul viral, din pagina Trenduri.</p></section>
      ) : (
        <div className="clip-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {trends.map((t) => (
            <div key={t.id} className="card tight" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 17, fontWeight: 600 }}>{t.name}</div>
              {typeof t.structure === 'string' ? <p style={{ fontSize: 14, color: 'var(--text-2)' }}>{t.structure}</p> : null}
              <div className="muted small">{[t.hook ? `Hook: ${t.hook}` : null, t.sound_cue ? `Sunet: ${t.sound_cue}` : null].filter(Boolean).join(' · ')}</div>
              {t.source_url && <a href={t.source_url} target="_blank" rel="noreferrer" className="small">Sursa</a>}
            </div>
          ))}
        </div>
      )}
    </>
  )
}

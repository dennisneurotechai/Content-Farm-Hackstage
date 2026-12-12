import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { briefStage, when, type Brief, type Script } from '../lib/data'
import Icon from '../components/Icon'
import { useSticky } from '../lib/cache'
import FilterBar from '../components/FilterBar'

type Row = { b: Brief; s?: Script; clip: boolean }
type Filter = 'all' | 'review' | 'work' | 'failed'

// Lista brief-urilor (docs/design/ecrane/Briefuri.dc.html). `briefs` nu e în Realtime, deci interogare la 5 s.
export default function Briefuri() {
  const created = (useLocation().state as { created?: boolean } | null)?.created
  const [rows, setRows] = useSticky<Row[] | null>('briefuri', null)
  const [err, setErr] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) return
      const [b, s, c] = await Promise.all([
        supabase.from('briefs').select('*').order('created_at', { ascending: false }).limit(50),
        supabase.from('scripts').select('id, brief_id, status, title:storyboard->>title, created_at').order('created_at', { ascending: false }).limit(200),
        supabase.from('clips').select('script_id').limit(500),
      ])
      if (!alive) return
      if (b.error) { setErr(b.error.message); return }
      setErr(null)
      const scripts = ((s.data as (Script & { title?: string })[]) ?? []).map((x) => ({ ...x, storyboard: { title: x.title } }))
      const withClip = new Set(((c.data as { script_id: string }[]) ?? []).map((x) => x.script_id))
      setRows(((b.data as Brief[]) ?? []).map((brief) => {
        const sc = scripts.find((x) => x.brief_id === brief.id)
        return { b: brief, s: sc, clip: !!sc && withClip.has(sc.id) }
      }))
    }
    load()
    const t = setInterval(load, 5000)
    return () => { alive = false; clearInterval(t) }
  }, [])

  const staged = (rows ?? []).map((r) => ({ ...r, st: briefStage(r.b, r.s, r.clip) }))
  const shown = staged.filter((r) => !q.trim() || (r.s?.storyboard?.title || r.b.subject).toLowerCase().includes(q.trim().toLowerCase())).filter((r) =>
    filter === 'all' ? true : filter === 'failed' ? r.st[1] === 'red' : filter === 'review' ? r.st[0] === 'Storyboard de aprobat' || r.st[0] === 'Clip montat' : r.st[1] === 'blue' && r.st[0] !== 'Storyboard de aprobat')
  const count = (f: Filter) => staged.filter((r) => f === 'failed' ? r.st[1] === 'red' : f === 'review' ? r.st[0] === 'Storyboard de aprobat' || r.st[0] === 'Clip montat' : r.st[1] === 'blue' && r.st[0] !== 'Storyboard de aprobat').length
  const link = (r: Row) => (r.s ? `/briefuri/${r.b.id}` : '/briefuri')

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Brief-uri</h1>
          <p>Fiecare idee, de la brief la clip. Statusul vine din pipeline și se actualizează singur.</p>
        </div>
        <div className="title-actions"><Link to="/briefuri/nou" className="btn btn-primary">+ Brief</Link></div>
      </div>

      {created && <div className="alert alert-ok fade-in" style={{ marginBottom: 16 }}>Brief-ul a pornit. Apare aici cu statusul lui; storyboard-ul vine în câteva minute.</div>}
      {err && <div className="alert alert-error" style={{ marginBottom: 16 }}>Nu se încarcă lista: {err}</div>}

      <label className="search"><Icon name="search" size={18} /><input type="search" aria-label="Caută un brief" placeholder="Caută un brief" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <FilterBar value={filter} onChange={setFilter}
        options={([['all', 'Toate'], ['review', 'De aprobat'], ['work', 'În lucru'], ['failed', 'Eșuate']] as [Filter, string][]).map(([f, l]) => [f, f !== 'all' && rows ? `${l} · ${count(f)}` : l] as [Filter, string])} />

      {rows === null ? (
        <div className="card"><div className="skeleton" style={{ height: 180 }} /></div>
      ) : shown.length === 0 ? (
        <section className="card empty">
          <span className="bubble"><Icon name="doc" size={30} /></span>
          <h2 style={{ fontSize: 20 }}>{rows.length ? 'Nimic aici' : 'Niciun brief încă'}</h2>
          <p className="muted">Scrie o idee; pipeline-ul o transformă în storyboard.</p>
          <Link to="/briefuri/nou" className="btn btn-primary">+ Brief</Link>
        </section>
      ) : (
        <>
          <section className="card hide-mobile" style={{ padding: '12px 8px 8px' }}>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '40%' }}>Brief-ul</th>
                    <th scope="col" style={{ width: '16%' }}>Scopul</th>
                    <th scope="col" style={{ width: '26%' }}>Unde e</th>
                    <th scope="col" style={{ width: '18%' }}>Actualizat</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.b.id}>
                      <th scope="row"><Link to={link(r)} className="ellipsis" style={{ display: 'block', color: 'inherit', textDecoration: 'none', maxWidth: 420 }}>{r.s?.storyboard?.title || r.b.subject}</Link></th>
                      <td className="muted">{r.b.goal === 'tickets' ? 'Vânzare de bilete' : 'Lansare de piesă'}</td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                          <span className={`pill pill-${r.st[1]}`}>{r.st[0]}</span>
                          <span className="muted" style={{ fontSize: 12 }}>{r.st[2]}</span>
                        </div>
                      </td>
                      <td className="muted">{when(r.b.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <div className="show-mobile" style={{ flexDirection: 'column', gap: 10 }}>
            {shown.map((r) => (
              <Link key={r.b.id} to={link(r)} className="card" style={{ padding: 14, textDecoration: 'none', color: 'inherit', display: 'block' }}>
                <div className="ellipsis" style={{ fontSize: 15, fontWeight: 600 }}>{r.s?.storyboard?.title || r.b.subject}</div>
                <div className="muted" style={{ fontSize: 12, margin: '2px 0 8px' }}>{r.b.goal === 'tickets' ? 'Bilete' : 'Piesă'} · {when(r.b.updated_at)}</div>
                <span className={`pill pill-${r.st[1]}`}>{r.st[0]}</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  )
}

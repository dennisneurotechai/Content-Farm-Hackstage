// Pagina /briefuri: lista brief-urilor cu starea fiecăruia. Folosită din meniul principal; citește briefs, scripts, clips din Supabase.
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { briefStage, when, type Brief, type Script } from '../lib/data'
import Icon from '../components/Icon'
import { useSticky } from '../lib/cache'
import FilterBar from '../components/FilterBar'
import PageHeader from '../components/PageHeader'
import Toolbar from '../components/Toolbar'
import '../styles/briefuri.css'

type Row = { b: Brief; s?: Script; clip: boolean }
type Filter = 'all' | 'review' | 'work' | 'failed'

// Lista brief-urilor, șablonul din docs/17-interfata.md: PageHeader, Toolbar (căutare + filtrul de stare), tabel pe desktop,
// rânduri compacte pe telefon. `briefs` nu e în Realtime, deci interogare la 5 s. Doar citește (briefs, scripts, clips).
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

  const title = (r: Row) => r.s?.storyboard?.title || r.b.subject
  const goal = (r: Row) => (r.b.goal === 'tickets' ? 'Vânzare de bilete' : 'Lansare de piesă')

  return (
    <>
      <PageHeader title="Brief-uri" subtitle="Fiecare idee, de la brief la clip; starea se actualizează singură." />

      {created && <div className="alert alert-ok fade-in bf-alert">Brief-ul a pornit. Apare aici cu starea lui; storyboard-ul vine în câteva minute.</div>}
      {err && <div className="alert alert-error bf-alert">Nu se încarcă lista: {err}</div>}

      {/* Un singur rând de control: căutarea în stânga, filtrul de stare în dreapta (pe telefon, meniu compact). */}
      <div className="bf-toolbar">
      <Toolbar search={q} onSearch={setQ} placeholder="Caută un brief">
        <FilterBar value={filter} onChange={setFilter}
          options={([['all', 'Toate'], ['review', 'De aprobat'], ['work', 'În lucru'], ['failed', 'Eșuate']] as [Filter, string][]).map(([f, l]) => [f, f !== 'all' && rows ? `${l} · ${count(f)}` : l] as [Filter, string])} />
      </Toolbar>
      </div>

      {rows === null ? (
        <div className="card"><div className="skeleton bf-skel" /></div>
      ) : shown.length === 0 ? (
        // Ecranul gol: un buton spre creare doar când nu există niciun brief; când filtrul nu prinde nimic, fără buton.
        <section className="card empty bf-empty">
          <span className="bubble"><Icon name="doc" size={30} /></span>
          <h2>{rows.length ? 'Niciun brief aici' : 'Niciun brief încă'}</h2>
          <p className="muted">{rows.length ? 'Schimbă filtrul sau caută alt titlu.' : 'Scrie o idee; sistemul o transformă în storyboard, apoi în clip.'}</p>
          {!rows.length && <Link to="/briefuri/nou" className="btn btn-primary">Scrie primul brief</Link>}
        </section>
      ) : (
        <>
          {/* Desktop: un card cu tabel. */}
          <section className="card hide-mobile bf-table-card">
            <div className="table-wrap">
              <table className="table bf-table">
                <thead>
                  <tr>
                    <th scope="col" className="c-title">Brief-ul</th>
                    <th scope="col" className="c-goal">Scopul</th>
                    <th scope="col" className="c-stage">Starea</th>
                    <th scope="col" className="c-when">Actualizat</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.b.id}>
                      <th scope="row"><Link to={link(r)} className="ellipsis">{title(r)}</Link></th>
                      <td className="muted">{goal(r)}</td>
                      <td>
                        <div className="bf-stage">
                          <span className={`pill pill-${r.st[1]}`}>{r.st[0]}</span>
                          <small>{r.st[2]}</small>
                        </div>
                      </td>
                      <td className="muted">{when(r.b.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {/* Telefon: același card, rânduri compacte (titlu, scop și dată; starea în dreapta). */}
          <section className="card show-mobile bf-mlist">
            <div className="bf-people">
              {shown.map((r) => (
                <Link key={r.b.id} to={link(r)} className="row-line bf-mrow">
                  <div>
                    <b className="one-line">{title(r)}</b>
                    <small className="one-line">{r.b.goal === 'tickets' ? 'Bilete' : 'Piesă'} · {when(r.b.updated_at)}</small>
                  </div>
                  <span className={`pill pill-${r.st[1]}`}>{r.st[0]}</span>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  )
}

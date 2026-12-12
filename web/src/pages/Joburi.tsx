import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import FilterBar from '../components/FilterBar'
import Icon from '../components/Icon'
import { useSticky } from '../lib/cache'
import { describeJob, useJobTitles } from '../lib/jobTitles'
import { JOB_STATUS, duration, modelLabel, money, when, type Job } from '../lib/data'

const PAGE = 25
type SortKey = 'created_at' | 'cost_usd' | 'status' | 'type'

// Tabelul de joburi (docs/design/ecrane/Tabele.dc.html): filtru, căutare, sortare, pagini; un rând deschide detaliul.
export default function Joburi() {
  const [rows, setRows] = useSticky<Job[] | null>('joburi', null)
  useJobTitles(rows ?? [])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [status, setStatus] = useState<'all' | Job['status']>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'created_at', asc: false })
  // Căutarea filtrează pagina încărcată; stă după useState-ul lui q (folosit înainte de declarare dădea „Cannot access before initialization”)
  const shown = (rows ?? []).filter((j) => { if (!q.trim()) return true; const d = describeJob(j); return `${d.title} ${d.action}`.toLowerCase().includes(q.trim().toLowerCase()) })

  useEffect(() => {
    if (!supabase) return
    const sb = supabase
    async function load() {
      let query = sb.from('jobs').select('*', { count: 'exact' })
      if (status !== 'all') query = query.eq('status', status)
      const { data, count } = await query.order(sort.key, { ascending: sort.asc, nullsFirst: false }).range(page * PAGE, page * PAGE + PAGE - 1)
      setRows((data as Job[]) ?? [])
      setTotal(count ?? 0)
    }
    load()
    const ch = sb.channel('joburi').on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, () => load()).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [page, status, sort])

  const pages = Math.max(1, Math.ceil(total / PAGE))
  const th = (label: string, key: SortKey, cls = '') => (
    <th scope="col" className={cls}>
      <button type="button" onClick={() => { setPage(0); setSort({ key, asc: sort.key === key ? !sort.asc : false }) }}
        style={{ border: 0, background: 'transparent', cursor: 'pointer', font: 'inherit', color: sort.key === key ? 'var(--text)' : 'inherit', padding: 0 }}>
        {label}{sort.key === key ? (sort.asc ? ' ↑' : ' ↓') : ''}
      </button>
    </th>
  )

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Joburile</h1>
          <p>Tot ce a rulat: pasul, modelul, încercările, durata și costul măsurat. Se actualizează singur.</p>
        </div>
      </div>

      <label className="search"><Icon name="search" size={18} /><input type="search" aria-label="Caută un clip sau o acțiune" placeholder="Caută un clip sau o acțiune" value={q} onChange={(e) => { setPage(0); setQ(e.target.value) }} /></label>
      <FilterBar value={status} onChange={(k) => { setPage(0); setStatus(k) }}
        options={[['all', 'Toate'], ['running', 'Rulează'], ['queued', 'În coadă'], ['failed', 'Eșuate'], ['done', 'Gata']]} />
      <div className="show-mobile" style={{ flexDirection: 'column', gap: 10, marginBottom: 12 }}>
        {shown.map((j) => {
          const [l, t] = JOB_STATUS[j.status]
          return (
            <Link key={j.id} to={`/joburi/${j.id}`} className="card" style={{ padding: 14, textDecoration: 'none', color: 'inherit', display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ flexGrow: 1, minWidth: 0 }}>
                <span className="one-line" style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{describeJob(j).title}</span>
                <span className="one-line muted" style={{ display: 'block', fontSize: 12, marginTop: 2 }}>{describeJob(j).action} · {j.model ? modelLabel(j.model) : j.provider ?? '–'} · {money(j.cost_usd)} · {when(j.created_at)}</span>
              </span>
              <span className={`pill pill-${t}`}>{l}</span>
            </Link>
          )
        })}
      </div>
      <section className="card hide-mobile" style={{ padding: '12px 8px 8px' }}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {th('Pasul', 'type')}
                <th scope="col" className="hide-mobile">Model</th>
                {th('Status', 'status')}
                <th scope="col" className="num hide-mobile">Încercări</th>
                <th scope="col" className="num hide-mobile">Durată</th>
                {th('Cost', 'cost_usd', 'num')}
                {th('Când', 'created_at', 'hide-mobile')}
              </tr>
            </thead>
            <tbody>
              {shown.map((j) => {
                const [l, t] = JOB_STATUS[j.status]
                return (
                  <tr key={j.id}>
                    <th scope="row"><Link to={`/joburi/${j.id}`} style={{ color: 'inherit', textDecoration: 'none' }}><span className="one-line" style={{ display: 'block', maxWidth: 360 }}>{describeJob(j).title}</span><span className="muted one-line" style={{ display: 'block', fontSize: 12, fontWeight: 400, maxWidth: 360 }}>{describeJob(j).action}</span></Link></th>
                    <td className="muted hide-mobile">{j.model ? modelLabel(j.model) : j.provider ?? '–'}</td>
                    <td><span className={`pill pill-${t}`}>{l}</span></td>
                    <td className="num hide-mobile">{j.attempts} din {j.max_attempts}</td>
                    <td className="num hide-mobile">{duration(j.started_at, j.finished_at)}</td>
                    <td className="num">{money(j.cost_usd)}</td>
                    <td className="muted hide-mobile">{when(j.created_at)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
      {rows && rows.length === 0 && <p className="muted" style={{ padding: '12px 16px 20px' }}>Niciun job cu filtrul ăsta.</p>}
      <section>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 8px 6px', fontSize: 13 }} className="muted">
          <span style={{ flexGrow: 1 }}>{total} joburi · pagina {page + 1} din {pages}</span>
          <button type="button" className="btn btn-secondary btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Înapoi</button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Înainte</button>
        </div>
      </section>
    </>
  )
}

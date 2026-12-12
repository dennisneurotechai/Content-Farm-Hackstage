import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import PageHeader from '../components/PageHeader'
import Toolbar from '../components/Toolbar'
import FilterBar from '../components/FilterBar'
import Icon from '../components/Icon'
import { useSticky } from '../lib/cache'
import { describeJob, useJobTitles } from '../lib/jobTitles'
import { JOB_STATUS, duration, modelLabel, money, when, type Job } from '../lib/data'
import '../styles/sistem.css'

// Pagina Joburi (ruta /joburi, grupul „Sistem”): tot ce a rulat, cu pasul, modelul, starea, încercările, durata, costul și când.
// Citește tabela `jobs` din Supabase pe pagini de câte PAGE rânduri, sortat pe server, și se reîncarcă singură la orice schimbare (realtime).
// Șablonul: PageHeader + Toolbar (căutarea și filtrul de stare pe un rând) + un card cu tabel pe desktop / rânduri compacte pe telefon.

const PAGE = 25 // rânduri pe pagină
type SortKey = 'created_at' | 'cost_usd' | 'status' | 'type'
type StatusFilter = 'all' | Job['status']

// Opțiunile filtrului de stare, în ordinea în care apar.
const STATUS_OPTIONS: [StatusFilter, string][] = [['all', 'Toate'], ['running', 'Rulează'], ['queued', 'În coadă'], ['failed', 'Eșuate'], ['done', 'Gata']]

// Modelul sau, în lipsa lui, furnizorul care a rulat pasul.
const engineOf = (j: Job) => (j.model ? modelLabel(j.model) : j.provider ?? '–')

export default function Joburi() {
  const [rows, setRows] = useSticky<Job[] | null>('joburi', null)
  useJobTitles(rows ?? [])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [status, setStatus] = useState<StatusFilter>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'created_at', asc: false })
  // Căutarea filtrează doar pagina încărcată (titlul lucrului și acțiunea); stă după useState-ul lui q.
  const needle = q.trim().toLowerCase()
  const shown = (rows ?? []).filter((j) => { if (!needle) return true; const d = describeJob(j); return `${d.title} ${d.action}`.toLowerCase().includes(needle) })

  // Încărcarea paginii curente + abonarea la schimbările din `jobs` (logica de date neschimbată).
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

  // Antet de coloană sortabil: un clic sortează descrescător, al doilea inversează; aria-sort pentru cititoarele de ecran.
  const th = (label: string, key: SortKey, cls = '') => {
    const on = sort.key === key
    return (
      <th scope="col" className={cls} aria-sort={on ? (sort.asc ? 'ascending' : 'descending') : 'none'}>
        <button type="button" className={`sys-sort${on ? ' on' : ''}`} onClick={() => { setPage(0); setSort({ key, asc: on ? !sort.asc : false }) }}>
          {label}{on && <span className="sys-sort-arrow" aria-hidden="true">{sort.asc ? '↑' : '↓'}</span>}
        </button>
      </th>
    )
  }

  return (
    <>
      <PageHeader title="Joburi" subtitle="Tot ce a rulat în sistem, cu modelul, încercările, durata și costul măsurat; lista se actualizează singură." />

      {/* .sys-toolbar: lasă căutarea să se strângă pe telefon (vezi sistem.css); de mutat în index.css. */}
      <div className="sys-toolbar">
      <Toolbar search={q} onSearch={(v) => { setPage(0); setQ(v) }} placeholder="Caută un clip sau un pas">
        <FilterBar value={status} onChange={(k) => { setPage(0); setStatus(k) }} options={STATUS_OPTIONS} />
      </Toolbar>
      </div>

      {rows === null ? (
        /* Prima încărcare: un schelet de înălțimea tabelului. */
        <section className="card" aria-busy="true"><div className="skeleton sys-skel" /></section>
      ) : rows.length === 0 ? (
        /* Ecranul gol: niciun pas cu starea aleasă. */
        <section className="card empty sys-empty-card">
          <div className="bubble"><Icon name="search" size={28} /></div>
          <h2>Niciun pas găsit</h2>
          <p className="muted">Niciun pas cu starea aleasă. Alege „Toate” ca să vezi tot ce a rulat.</p>
        </section>
      ) : (
        <section className="card sys-table-card">
          {/* Căutarea nu găsește nimic pe pagina încărcată: un rând de mesaj, paginile rămân. */}
          {shown.length === 0 && <p className="sys-nomatch">Nimic de pe pagina asta nu se potrivește cu „{q.trim()}”.</p>}
          {/* Desktop: tabelul, cu numerele aliniate la dreapta. */}
          {shown.length > 0 && <div className="table-wrap sys-table-wrap">
            <table className="table sys-table">
              <colgroup>
                <col /><col className="c-model" /><col className="c-status" /><col className="c-tries" /><col className="c-dur" /><col className="c-cost" /><col className="c-when" />
              </colgroup>
              <thead>
                <tr>
                  {th('Pasul', 'type')}
                  <th scope="col">Model</th>
                  {th('Stare', 'status')}
                  <th scope="col" className="num">Încercări</th>
                  <th scope="col" className="num">Durată</th>
                  {th('Cost', 'cost_usd', 'num')}
                  {th('Când', 'created_at', 'num')}
                </tr>
              </thead>
              <tbody>
                {shown.map((j) => {
                  const [l, t] = JOB_STATUS[j.status]
                  const d = describeJob(j)
                  return (
                    <tr key={j.id}>
                      <th scope="row">
                        <Link to={`/joburi/${j.id}`} className="sys-step"><span className="sys-step-title">{d.title}</span><span className="sys-step-sub">{d.action}</span></Link>
                      </th>
                      <td className="sys-cell-muted">{engineOf(j)}</td>
                      <td><span className={`pill pill-${t}`}>{l}</span></td>
                      <td className="num">{j.attempts} din {j.max_attempts}</td>
                      <td className="num">{duration(j.started_at, j.finished_at)}</td>
                      <td className="num">{money(j.cost_usd)}</td>
                      <td className="num sys-cell-muted">{when(j.created_at)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>}

          {/* Telefon: rânduri compacte, tot rândul e legătura. */}
          <div className="sys-list">
            {shown.map((j) => {
              const [l, t] = JOB_STATUS[j.status]
              const d = describeJob(j)
              return (
                <Link key={j.id} to={`/joburi/${j.id}`} className="sys-list-row">
                  <span className="sys-list-body">
                    <span className="sys-step-title">{d.title}</span>
                    <span className="sys-list-meta">{[d.action, j.cost_usd != null ? money(j.cost_usd) : null, when(j.created_at)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className={`pill pill-${t}`}>{l}</span>
                </Link>
              )
            })}
          </div>

          {/* Paginile (existau deja): totalul și Înapoi / Înainte. */}
          <div className="sys-pager">
            <span className="sys-pager-info">{total} pași · pagina {page + 1} din {pages}</span>
            <button type="button" className="btn btn-secondary btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Înapoi</button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Înainte</button>
          </div>
        </section>
      )}
    </>
  )
}

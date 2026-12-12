import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { CLIP_STATUS, JOB_STATUS, duration, jobLabel, mediaUrl, modelLabel, money, type Clip, type Job } from '../lib/data'
import Icon from '../components/Icon'
import FilterBar from '../components/FilterBar'

type Filter = 'all' | Clip['status']

// Clipuri (docs/design/ecrane/Clipuri.dc.html): galeria din `clips` și joburile din `jobs`, live prin Realtime.
export default function Clipuri() {
  const [clips, setClips] = useState<Clip[] | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')

  useEffect(() => {
    const sb = supabase
    if (!sb) return
    let alive = true
    async function load() {
      if (!sb) return
      const [c, j] = await Promise.all([
        sb.from('clips').select('id, script_id, variant, video_url, status, ai_label, created_at, scripts(storyboard)').order('created_at', { ascending: false }).limit(60),
        sb.from('jobs').select('*').order('created_at', { ascending: false }).limit(25),
      ])
      if (!alive) return
      if (c.error) { setErr(c.error.message); return }
      setErr(null)
      setClips((c.data as unknown as Clip[]) ?? [])
      setJobs((j.data as Job[]) ?? [])
    }
    load()
    // Realtime pe jobs și clips (migrarea 1); interogarea la 15 s e plasa de siguranță.
    const ch = sb.channel('clipuri')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clips' }, () => load())
      .subscribe()
    const t = setInterval(load, 15000)
    return () => { alive = false; clearInterval(t); sb.removeChannel(ch) }
  }, [])

  const shown = (clips ?? []).filter((c) => filter === 'all' || c.status === filter)
  const total = jobs.reduce((s, j) => s + (j.cost_usd ?? 0), 0)

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Clipuri</h1>
          <p>Clipurile montate, gata de aprobat, și fiecare job din spatele lor, cu costul măsurat.</p>
        </div>
        <div className="title-actions"><Link to="/briefuri/nou" className="btn btn-primary">+ Brief</Link></div>
      </div>
      {err && <div className="alert alert-error" style={{ marginBottom: 16 }}>Nu se încarcă: {err}</div>}

      <FilterBar value={filter} onChange={setFilter} options={[['all', 'Toate'], ['draft', 'De aprobat'], ['approved', 'Aprobate'], ['rejected', 'Respinse']]} />

      {clips === null ? (
        <div className="clip-grid" style={{ marginBottom: 40 }}>
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ aspectRatio: '9 / 16' }} />)}
        </div>
      ) : shown.length === 0 ? (
        <section className="card empty" style={{ marginBottom: 40 }}>
          <span className="bubble"><Icon name="clip" size={30} /></span>
          <h2 style={{ fontSize: 20 }}>{clips.length ? 'Niciun clip cu filtrul ăsta' : 'Niciun clip încă'}</h2>
          <p className="muted">Pornește un brief; clipul apare aici după montaj.</p>
          <Link to="/briefuri/nou" className="btn btn-primary">+ Brief</Link>
        </section>
      ) : (
        <div className="clip-grid" style={{ marginBottom: 40 }}>
          {shown.map((c) => {
            const [label, tone] = CLIP_STATUS[c.status]
            const url = mediaUrl(c.video_url)
            const title = c.scripts?.storyboard?.title ?? 'Clip'
            return (
              <Link key={c.id} to={`/clipuri/${c.id}`} className="clip-card">
                <div className="clip-media">
                  {url ? <video src={`${url}#t=0.5`} muted playsInline preload="metadata" /> : (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.8)', fontSize: 13 }}>Se montează…</div>
                  )}
                  {c.ai_label && <span className="glass-tag">Generat cu AI</span>}
                </div>
                <div style={{ padding: '0 4px 4px' }}>
                  <div className="clip-title">{title}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                    <span className="muted one-line" style={{ fontSize: 13, flex: '1 1 0' }}>Varianta {c.variant}</span>
                    <span className={`pill pill-${tone}`}>{label}</span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}

      <section className="card" style={{ padding: '24px 8px 8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px 12px' }}>
          <div style={{ flexGrow: 1 }}>
            <h2>Joburile</h2>
            <div className="muted small" style={{ marginTop: 2 }}>Ultimele 25 · se actualizează singur · <Link to="/joburi">toate joburile</Link></div>
          </div>
          <span style={{ fontSize: 14 }} className="muted">Cost <b style={{ color: 'var(--text)' }}>{money(total)}</b></span>
        </div>
        {jobs.length === 0 ? (
          <p className="muted" style={{ padding: '8px 16px 20px' }}>Niciun job încă.</p>
        ) : (
          <>
          <div className="show-mobile" style={{ flexDirection: 'column', padding: '0 16px 8px' }}>
            {jobs.map((j) => {
              const [label, tone] = JOB_STATUS[j.status]
              return (
                <Link key={j.id} to={`/joburi/${j.id}`} className="row-line" style={{ color: 'inherit', textDecoration: 'none' }}>
                  <span style={{ flexGrow: 1, minWidth: 0 }}>
                    <span className="one-line" style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{jobLabel(j)}</span>
                    <span className="one-line muted" style={{ display: 'block', fontSize: 12 }}>{j.model ? modelLabel(j.model) : j.provider ?? '–'} · {money(j.cost_usd)}</span>
                  </span>
                  <span className={`pill pill-${tone}`}>{label}</span>
                </Link>
              )
            })}
          </div>
          <div className="table-wrap hide-mobile">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col" style={{ width: '28%' }}>Pasul</th>
                  <th scope="col" style={{ width: '20%' }}>Model</th>
                  <th scope="col" style={{ width: '18%' }}>Status</th>
                  <th scope="col" className="num" style={{ width: '10%' }}>Durată</th>
                  <th scope="col" className="num" style={{ width: '12%' }}>Cost</th>
                  <th scope="col" className="num hide-mobile" style={{ width: '12%' }}>Credite</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => {
                  const [label, tone] = JOB_STATUS[j.status]
                  return (
                    <tr key={j.id}>
                      <th scope="row"><Link to={`/joburi/${j.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>{jobLabel(j)}</Link></th>
                      <td className="muted">{j.model ? modelLabel(j.model) : j.provider ?? '–'}</td>
                      <td>
                        <span className={`pill pill-${tone}`} title={j.error ?? undefined}>{label}{j.status === 'failed' || j.attempts > 1 ? ` · ${j.attempts}/${j.max_attempts}` : ''}</span>
                      </td>
                      <td className="num">{duration(j.started_at, j.finished_at)}</td>
                      <td className="num">{money(j.cost_usd)}</td>
                      <td className="num hide-mobile muted">{j.cost_credits?.toLocaleString('ro-RO') ?? '–'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
      <p className="muted" style={{ fontSize: 12, margin: '16px 8px 0' }}>Costurile sunt cele scrise de fiecare job în tabela jobs, nu estimări.</p>
    </>
  )
}

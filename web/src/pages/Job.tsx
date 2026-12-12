import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { JOB_STATUS, duration, mediaUrl, modelLabel, money, when, type Job as JobRow } from '../lib/data'
import { describeJob, useJobTitles } from '../lib/jobTitles'
import Modal from '../components/Modal'

type Full = JobRow & { output: Record<string, unknown> | null; worker_id: string | null }

// Detaliul unui job (docs/design/ecrane/Secundare.dc.html). „Reîncearcă” îl pune înapoi în coadă, cu o încercare în plus.
export default function Job() {
  const { id } = useParams()
  const [job, setJob] = useState<Full | null | undefined>(undefined)
  useJobTitles(job ? [job] : [])
  const [ask, setAsk] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase || !id) return
    const { data } = await supabase.from('jobs').select('*').eq('id', id).maybeSingle()
    setJob((data as Full) ?? null)
  }, [id])

  useEffect(() => {
    const sb = supabase
    if (!sb) return
    load()
    const ch = sb.channel('job-' + id).on('postgres_changes', { event: '*', schema: 'public', table: 'jobs', filter: `id=eq.${id}` }, () => load()).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [id, load])

  async function retry() {
    if (!supabase || !job) return
    setAsk(false)
    const { error } = await supabase.from('jobs')
      .update({ status: 'queued', error: null, run_after: new Date().toISOString(), max_attempts: Math.max(job.max_attempts, job.attempts + 1), finished_at: null })
      .eq('id', job.id).eq('status', 'failed')
    if (error) setErr('Nu s-a pus înapoi în coadă: ' + error.message)
    else load()
  }

  if (job === undefined) return <div className="card"><div className="skeleton" style={{ height: 240 }} /></div>
  if (job === null) return <section className="card empty"><h2>Jobul nu există</h2><Link to="/joburi" className="btn btn-secondary">Toate joburile</Link></section>

  const [l, t] = JOB_STATUS[job.status]
  const out = job.output ?? {}
  const link = mediaUrl((out.url ?? out.zip_url ?? out.path ?? null) as string | null)
  const rows: [string, string][] = [
    ['Tipul', job.type], ['Modelul', job.model ? modelLabel(job.model) : '–'], ['Furnizorul', job.provider ?? '–'],
    ['Încercări', `${job.attempts} din ${job.max_attempts}`], ['Durata', duration(job.started_at, job.finished_at)],
    ['Cost', money(job.cost_usd) + (job.cost_credits != null ? ` · ${job.cost_credits.toLocaleString('ro-RO')} credite` : '')],
    ['Pus în coadă', when(job.created_at)], ['Workerul', job.worker_id ?? '–'],
  ]

  return (
    <>
      <Link to="/joburi" className="crumb">Toate joburile</Link>
      <div className="title-row" style={{ marginTop: 8 }}>
        <div><h1 className="one-line">{describeJob(job).title}</h1><p style={{ display: 'block' }}>{describeJob(job).action}</p></div>
        <div className="title-actions">
          <span className={`pill pill-${t}`} style={{ fontSize: 14, padding: '8px 14px', alignSelf: 'center' }}>{l}</span>
          {job.status === 'failed' && <button type="button" className="btn btn-primary" onClick={() => setAsk(true)}>Reîncearcă</button>}
        </div>
      </div>
      {err && <div className="alert alert-error" style={{ marginBottom: 16 }}>{err}</div>}

      <div className="cols">
        <section className="card tight col-main" style={{ gap: 0 }}>
          {rows.map(([a, b]) => (
            <div key={a} className="row-line"><span className="muted" style={{ flexGrow: 1 }}>{a}</span><span style={{ fontWeight: 600, textAlign: 'right' }}>{b}</span></div>
          ))}
          {job.error && <div className="alert alert-error" style={{ marginTop: 12 }}>{job.error}</div>}
        </section>
        <aside className="col-side">
          {link && (
            <section className="card tight">
              <h2 style={{ marginBottom: 10 }}>Rezultatul</h2>
              {/\.(png|jpe?g|webp)$/i.test(link) ? <img src={link} alt="Rezultatul jobului" style={{ width: '100%', borderRadius: 18 }} /> : /\.mp4$/i.test(link) ? <video src={link} controls style={{ width: '100%', borderRadius: 18 }} /> : <a href={link} className="btn btn-tint">Deschide fișierul</a>}
            </section>
          )}
          <section className="card tight">
            <h2 style={{ marginBottom: 10 }}>Legături</h2>
            {job.clip_id && <div className="row-line"><Link to={`/clipuri/${job.clip_id}`}>Clipul</Link></div>}
            {job.avatar_id && <div className="row-line"><Link to={`/avatare/${job.avatar_id}`}>Avatarul</Link></div>}
            {!job.clip_id && !job.avatar_id && <p className="muted small">Fără clip sau avatar legat.</p>}
          </section>
        </aside>
      </div>

      {ask && (
        <Modal title="Reîncerci jobul?" text={`Se pune înapoi în coadă, cu încercarea ${job.attempts + 1}. ${job.cost_usd || job.provider === 'elevenlabs' ? 'Poate consuma din nou credite.' : ''}`}
          onClose={() => setAsk(false)}
          actions={<><button type="button" className="btn btn-secondary" onClick={() => setAsk(false)}>Înapoi</button><button type="button" className="btn btn-primary" onClick={retry}>Reîncearcă</button></>} />
      )}
    </>
  )
}

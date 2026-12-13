import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { JOB_STATUS, duration, mediaUrl, modelLabel, money, when, type Job as JobRow } from '../lib/data'
import { describeJob, useJobTitles } from '../lib/jobTitles'
import PageHeader from '../components/PageHeader'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import '../styles/sistem.css'

// Pagina unui pas (ruta /joburi/:id, grupul „Sistem”): detaliile ca listă etichetă–valoare, eroarea într-un card monospațiat,
// rezultatul și legăturile (brief, clip, avatar) în coloana laterală de 320 px. Citește rândul din `jobs` și se reîncarcă la schimbări.
// „Reîncearcă” (doar pentru un pas eșuat) îl pune înapoi în coadă, cu o încercare în plus. Legătura „‹ Joburi” o pune Shell.tsx.

type Full = JobRow & { output: Record<string, unknown> | null; worker_id: string | null }

// Brief-ul pasului: ruta /briefuri/:id cere id-ul brief-ului, pe care doar pasul de scenariu îl are în input (brief_id).
// Pentru ceilalți pași ar trebui o citire în plus din `scripts` (script_id → brief_id), deci legătura lipsește.
const briefOf = (j: JobRow) => (j.input?.brief_id as string | undefined) || null

export default function Job() {
  const { id } = useParams()
  const [job, setJob] = useState<Full | null | undefined>(undefined)
  useJobTitles(job ? [job] : [])
  const [ask, setAsk] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // Citirea rândului (neschimbată).
  const load = useCallback(async () => {
    if (!supabase || !id) return
    const { data } = await supabase.from('jobs').select('*').eq('id', id).maybeSingle()
    setJob((data as Full) ?? null)
  }, [id])

  // Abonarea la schimbările acestui rând.
  useEffect(() => {
    const sb = supabase
    if (!sb) return
    load()
    const ch = sb.channel('job-' + id).on('postgres_changes', { event: '*', schema: 'public', table: 'jobs', filter: `id=eq.${id}` }, () => load()).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [id, load])

  // Reîncercarea: doar un pas eșuat trece înapoi în coadă (scrierea neschimbată).
  async function retry() {
    if (!supabase || !job) return
    setAsk(false)
    const { error } = await supabase.from('jobs')
      .update({ status: 'queued', error: null, run_after: new Date().toISOString(), max_attempts: Math.max(job.max_attempts, job.attempts + 1), finished_at: null })
      .eq('id', job.id).eq('status', 'failed')
    if (error) setErr('Nu s-a pus înapoi în coadă: ' + error.message)
    else load()
  }

  // Încărcarea și pasul inexistent.
  if (job === undefined) return <section className="card" aria-busy="true"><div className="skeleton sys-skel" /></section>
  if (job === null) {
    return (
      <section className="card empty">
        <div className="bubble"><Icon name="warn" size={28} /></div>
        <h2>Pasul nu există</h2>
        <p className="muted">A fost șters sau legătura e greșită.</p>
        <Link to="/joburi" className="btn btn-secondary"><Icon name="list" size={16} />Toate joburile</Link>
      </section>
    )
  }

  const [l, t] = JOB_STATUS[job.status]
  const d = describeJob(job)
  const out = job.output ?? {}
  const link = mediaUrl((out.url ?? out.zip_url ?? out.path ?? null) as string | null)
  const briefId = briefOf(job)

  // Lista etichetă–valoare din coloana principală; valorile lipsă apar ca „–”.
  const rows: [string, string, boolean?][] = [
    ['Privește', d.title],
    ['Modelul', job.model ? modelLabel(job.model) : '–'],
    ['Furnizorul', job.provider ?? '–'],
    ['Încercări', `${job.attempts} din ${job.max_attempts}`],
    ['Durata', duration(job.started_at, job.finished_at)],
    ['Costul', money(job.cost_usd)],
    ...(job.cost_credits != null ? [['Credite', job.cost_credits.toLocaleString('ro-RO')] as [string, string]] : []),
    ['Pus în coadă', when(job.created_at)],
    ['Pornit', job.started_at ? when(job.started_at) : '–'],
    ['Terminat', job.finished_at ? when(job.finished_at) : '–'],
    ['Rulat pe', job.worker_id ?? '–', true],
  ]

  // Legăturile spre obiectele pe care le privește pasul.
  const links: { to: string; label: string; hint: string }[] = [
    ...(briefId ? [{ to: `/briefuri/${briefId}`, label: 'Brief-ul', hint: 'Storyboard-ul și cadrele' }] : []),
    ...(job.clip_id ? [{ to: `/clipuri/${job.clip_id}`, label: 'Clipul', hint: 'Montajul și variantele' }] : []),
    ...(job.avatar_id ? [{ to: `/avatare/${job.avatar_id}`, label: 'Avatarul', hint: 'Fișa și planșele' }] : []),
  ]

  return (
    <>
      <PageHeader
        title={d.action}
        meta={<><span className={`pill pill-${t}`}>{l}</span><span>{d.title}</span><span aria-hidden="true">·</span><span>{when(job.created_at)}</span></>}
        actions={job.status === 'failed' ? <button type="button" className="btn btn-primary" onClick={() => setAsk(true)}><Icon name="retry" size={16} />Reîncearcă</button> : undefined}
      />
      {err && <div className="alert alert-error sys-alert" role="alert">{err}</div>}

      <div className="sys-detail">
        <div className="sys-main">
          <section className="card">
            <h2 className="sys-card-title">Detalii</h2>
            <dl className="sys-dl">
              {rows.map(([a, b, mono]) => (
                <div key={a} className="sys-dl-row"><dt>{a}</dt><dd className={mono ? 'sys-mono' : undefined}>{b}</dd></div>
              ))}
            </dl>
          </section>
          {job.error && (
            <section className="card sys-error" aria-labelledby="sys-err-title">
              <h2 id="sys-err-title" className="sys-card-title">Eroarea</h2>
              <pre>{job.error}</pre>
            </section>
          )}
        </div>

        <aside className="sys-side">
          {link && (
            <section className="card">
              <h2 className="sys-card-title">Rezultatul</h2>
              {/\.(png|jpe?g|webp)$/i.test(link) ? <img src={link} alt="Rezultatul pasului" className="sys-media" loading="lazy" />
                : /\.mp4$/i.test(link) ? <video src={link} controls preload="metadata" className="sys-media" />
                : <a href={link} className="btn btn-tint" target="_blank" rel="noopener noreferrer"><Icon name="external" size={16} />Deschide fișierul</a>}
            </section>
          )}
          <section className="card">
            <h2 className="sys-card-title">Legături</h2>
            {links.length ? (
              <nav className="sys-links" aria-label="Legăturile pasului">
                {links.map((x) => (
                  <Link key={x.to} to={x.to} className="sys-link">
                    <span className="sys-link-label">{x.label}<small>{x.hint}</small></span>
                    <span className="sys-link-chev"><Icon name="chev" size={16} /></span>
                  </Link>
                ))}
              </nav>
            ) : <p className="muted small">Pasul nu e legat de un brief, un clip sau un avatar.</p>}
          </section>
        </aside>
      </div>

      {ask && (
        <Modal title="Reîncerci pasul?" text={`Se pune înapoi în coadă, cu încercarea ${job.attempts + 1}. ${job.cost_usd || job.provider === 'elevenlabs' ? 'Poate consuma din nou credite.' : ''}`}
          onClose={() => setAsk(false)}
          actions={<><button type="button" className="btn btn-secondary" onClick={() => setAsk(false)}><Icon name="back" size={16} />Înapoi</button><button type="button" className="btn btn-primary" onClick={retry}><Icon name="retry" size={16} />Reîncearcă</button></>} />
      )}
    </>
  )
}

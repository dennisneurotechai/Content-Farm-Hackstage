// Pagina unui clip (ruta /clipuri/:id, docs/17-interfata.md): antetul cu titlul, starea, varianta, durata și acțiunile Respinge / Aprobă;
// player-ul vertical cu filele variantelor în stânga, panoul în dreapta (cere o modificare, descarcă, publicare, producția).
// Citește clips (clipul și variantele lui), edits, posts, jobs și script_costs, live prin Realtime + la 15 s.
// Scrie: clips.status (aprobă / respinge; aprobarea pune publish.post pe Instagram și TikTok prin trigger, migrarea 4),
// edits (o modificare cerută în text) și jobs (exportul pentru Premiere, montage.export_xml). Stilurile: styles/clipuri.css.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { CLIP_STATUS, EDIT_STATUS, JOB_STATUS, POST_STATUS, aiTag, mediaUrl, money, platformLabel, variantName, when, type Clip as ClipRow, type Edit, type Job, type Post } from '../lib/data'
import { describeJob } from '../lib/jobTitles'
import Modal from '../components/Modal'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import '../styles/clipuri.css'
import { posterOf } from '../components/Media'

// O variantă a clipului, cu lista de piste (timeline) a montajului.
type Sibling = ClipRow & { timeline: unknown }

// Componenta paginii: încarcă clipul și tot ce ține de el, apoi desenează antetul, player-ul și panoul.
export default function Clip() {
  const { id } = useParams()
  const nav = useNavigate()
  const { session } = useAuth()
  const [clip, setClip] = useState<Sibling | null | undefined>(undefined)
  const [siblings, setSiblings] = useState<Sibling[]>([])
  const [edits, setEdits] = useState<Edit[]>([])
  const [posts, setPosts] = useState<Post[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [scriptCost, setScriptCost] = useState<number | null>(null)
  const [prompt, setPrompt] = useState('')
  const [modal, setModal] = useState<'approve' | 'reject' | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [videoDur, setVideoDur] = useState<number | null>(null)   // durata citită din video, când momentul nu are interval

  // Încarcă clipul, apoi în paralel variantele, modificările, postările, pașii și costul scenariului.
  const load = useCallback(async () => {
    if (!supabase || !id) return
    const c = await supabase.from('clips').select('id, script_id, variant, video_url, status, ai_label, created_at, timeline, scripts(storyboard)').eq('id', id).maybeSingle()
    const row = (c.data as unknown as Sibling) ?? null
    setClip(row)
    if (!row) return
    const [s, e, p, j, k] = await Promise.all([
      supabase.from('clips').select('id, script_id, variant, video_url, status, ai_label, created_at, timeline').eq('script_id', row.script_id).neq('status', 'replaced').order('variant'),
      supabase.from('edits').select('*').eq('clip_id', id).order('created_at', { ascending: false }),
      supabase.from('posts').select('*').eq('clip_id', id).order('created_at', { ascending: false }),
      supabase.from('jobs').select('*').eq('clip_id', id).order('created_at', { ascending: false }).limit(20),
      supabase.from('script_costs').select('cost_usd').eq('script_id', row.script_id).maybeSingle(),
    ])
    setSiblings((s.data as Sibling[]) ?? [])
    setEdits((e.data as Edit[]) ?? [])
    setPosts((p.data as Post[]) ?? [])
    setJobs((j.data as Job[]) ?? [])
    setScriptCost((k.data as { cost_usd: number | null } | null)?.cost_usd ?? null)
  }, [id])

  // Durata citită din video ține de varianta afișată: se golește la schimbarea variantei.
  useEffect(() => { setVideoDur(null) }, [id])

  // Realtime pe clips, edits, jobs, posts; interogarea la 15 s e plasa de siguranță.
  useEffect(() => {
    const sb = supabase
    if (!sb) return
    load()
    const ch = sb.channel('clip-' + id)
    for (const t of ['clips', 'edits', 'jobs', 'posts']) ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => load())
    ch.subscribe()
    const t = setInterval(load, 15000)
    return () => { clearInterval(t); sb.removeChannel(ch) }
  }, [id, load])

  // Aprobă sau respinge clipul (clips.status); aprobarea pornește publicarea prin trigger.
  async function setStatus(status: 'approved' | 'rejected') {
    if (!supabase || !clip) return
    setModal(null)
    setBusy(true)
    const patch = status === 'approved' ? { status, approved_by: session?.user.email ?? 'echipa' } : { status }
    const { error } = await supabase.from('clips').update(patch).eq('id', clip.id)
    setBusy(false)
    if (error) setErr('Nu s-a salvat: ' + error.message)
    else load()
  }

  // Trimite o modificare cerută în text (edits); iese ca variantă nouă.
  async function sendEdit(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !clip || !prompt.trim()) return
    setBusy(true)
    const { error } = await supabase.from('edits').insert({ clip_id: clip.id, prompt: prompt.trim() })
    setBusy(false)
    if (error) setErr('Modificarea nu s-a trimis: ' + error.message)
    else { setPrompt(''); load() }
  }

  // Pornește exportul pentru Premiere (job montage.export_xml).
  async function exportPremiere() {
    if (!supabase || !clip) return
    setBusy(true)
    const { error } = await supabase.from('jobs').insert({ type: 'montage.export_xml', input: { clip_id: clip.id }, clip_id: clip.id, script_id: clip.script_id })
    setBusy(false)
    if (error) setErr('Exportul nu a pornit: ' + error.message)
    else load()
  }

  // Stările de încărcare și de clip inexistent.
  if (clip === undefined) return <div className="clip-detail" aria-busy="true"><div className="skeleton shimmer clip-skel-player" /><div className="skeleton shimmer clip-skel-panel" /></div>
  if (clip === null) return <section className="card empty"><span className="bubble"><Icon name="clip" size={30} /></span><h2>Clipul nu există</h2><p className="muted">A fost șters sau legătura e greșită.</p><Link to="/clipuri" className="btn btn-secondary">Înapoi la Clipuri</Link></section>

  const url = mediaUrl(clip.video_url)
  const [label, tone] = CLIP_STATUS[clip.status]
  const sb = clip.scripts?.storyboard
  const title = sb?.title ?? 'Clip'
  const tag = aiTag(clip, sb)
  // Durata: din intervalul momentului în emisiune; altfel din video, după ce i se încarcă metadatele.
  const src = sb?.source
  const dur = src?.end_s != null && src?.start_s != null ? Math.round(src.end_s - src.start_s) : videoDur
  const exportJob = jobs.find((j) => j.type === 'montage.export_xml')
  const exporting = exportJob?.status === 'queued' || exportJob?.status === 'running'
  const zip = exportJob?.status === 'done' ? mediaUrl(((exportJob as unknown as { output?: { zip_url?: string; path?: string } }).output?.zip_url) ?? null) : null
  const cost = (scriptCost ?? 0) + jobs.filter((j) => !j.script_id).reduce((t, j) => t + (j.cost_usd ?? 0), 0)
  // Cifrele de cost și de pași apar doar când au ce spune (pe clipurile din emisiuni sunt de obicei zero).
  const showCost = cost > 0
  const showStats = showCost || jobs.length > 0

  return (
    <div className="clip-page">
      <PageHeader
        title={title}
        meta={<>
          <span className={`pill pill-${tone}`}>{label}</span>
          <span>{[variantName(clip.variant, sb), dur != null ? `${dur} s` : null, when(clip.created_at)].filter(Boolean).join(' · ')}</span>
        </>}
        actions={clip.status === 'draft' && url ? <>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setModal('reject')}>Respinge</button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setModal('approve')}>Aprobă</button>
        </> : undefined}
      />
      {err && <div className="alert alert-error clip-alert" role="alert">{err}</div>}

      <div className="clip-detail">
        {/* Stânga: player-ul vertical și, sub el, filele variantelor ca un singur .seg. */}
        <div className="clip-stage">
          <div className="player">
            {url ? <video src={url} poster={posterOf(url) || undefined} controls playsInline preload="metadata" onLoadedMetadata={(e) => setVideoDur(Number.isFinite(e.currentTarget.duration) ? Math.round(e.currentTarget.duration) : null)} /> : (
              <div className="clip-player-empty"><span className="moment-ph-ic"><Icon name="clip" size={24} /></span>Se montează</div>
            )}
            {tag && <span className="glass-tag">{tag}</span>}
          </div>
          {siblings.length > 1 && (
            <div className="seg clip-variants" aria-label="Variantele clipului">
              {siblings.map((s) => (
                <button key={s.id} type="button" aria-current={s.id === clip.id ? 'page' : undefined} className={s.id === clip.id ? 'on' : ''} onClick={() => nav(`/clipuri/${s.id}`)}>{siblings.length > 3 ? variantName(s.variant, sb).replace('Varianta ', '') : variantName(s.variant, sb)}</button>
              ))}
            </div>
          )}
        </div>

        {/* Dreapta: modificarea, descărcarea, publicarea, apoi costul și pașii (doar dacă există). */}
        <div className="clip-panel">
          <section className="card tight">
            <form onSubmit={sendEdit}>
              <label className="label" htmlFor="ed">Cere o modificare</label>
              <div className="clip-edit-row">
                <input id="ed" className="input" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="De exemplu: taie secundele 3–5" />
                <button type="submit" className="btn btn-tint" disabled={busy || !prompt.trim()}>Cere modificarea</button>
              </div>
              <div className="clip-chips">
                {['Alt hook', 'Fără muzică', 'Subtitrări mai mari'].map((x) => (
                  <button key={x} type="button" className="pill pill-gray chip-btn" onClick={() => setPrompt(x)}>{x}</button>
                ))}
              </div>
            </form>
            {edits.length > 0 && (
              <div className="clip-history">
                <div className="clip-history-label">Istoric</div>
                {edits.map((e) => {
                  const [l, t] = EDIT_STATUS[e.status] ?? [e.status, 'gray']
                  return (
                    <div key={e.id} className="row-line clip-row-wrap">
                      <span className="one-line clip-row-text">„{e.prompt}”</span>
                      {e.result_clip_id && <Link to={`/clipuri/${e.result_clip_id}`} className="small">Vezi varianta</Link>}
                      <span className={`pill pill-${t}`}>{l}</span>
                      {(e.note || e.error) && <div className="clip-row-sub">{e.error ?? e.note}</div>}
                    </div>
                  )
                })}
              </div>
            )}
            <p className="clip-note">Se reface doar pasul atins; modificarea iese ca variantă nouă, originalul rămâne.</p>
          </section>

          <section className="card tight">
            <h2>Descarcă</h2>
            <div className="export-row">
              <button type="button" className={`btn btn-secondary btn-sm pr-pill${exporting ? ' working' : ''}`} disabled={busy || exporting} onClick={exportPremiere} aria-label="Pregătește exportul pentru Premiere" title={exporting ? 'Se pregătește exportul pentru Premiere' : 'Export pentru Premiere (proiect XML + fișiere)'}>
                <svg viewBox="0 0 40 40" width="20" height="20" aria-hidden="true"><rect width="40" height="40" rx="9" fill="#00005B" /><text x="20" y="27" textAnchor="middle" fontFamily="-apple-system, 'SF Pro Display', sans-serif" fontWeight="700" fontSize="19" fill="#9999FF">Pr</text></svg>Premiere
              </button>
              {zip && <a href={zip} className="btn btn-tint btn-sm" download>Pachetul Premiere</a>}
              {url && <a href={url} className="btn btn-secondary btn-sm" download>Video MP4</a>}
              {exporting && <span className="pill pill-blue">Se pregătește</span>}
              {exportJob?.status === 'failed' && <span className="pill pill-red" title={exportJob.error ?? undefined}>Exportul a eșuat</span>}
            </div>
          </section>

          <section className="card tight">
            <h2>Publicare</h2>
            {posts.length === 0 ? (
              <p className="muted small">{clip.status === 'approved' ? 'Postările pornesc acum, pe Instagram și TikTok.' : 'Pornește singură după aprobare: Instagram și TikTok, cu eticheta AI.'}</p>
            ) : posts.map((p) => {
              const [l, t] = POST_STATUS[p.status]
              return (
                <div key={p.id} className="row-line">
                  <span className="one-line clip-row-text">{platformLabel(p.platform)}<span className="muted small"> · {when(p.posted_at ?? p.created_at)}</span></span>
                  {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="small">Vezi postarea</a>}
                  <span className={`pill pill-${t}`} title={p.error ?? undefined}>{l}</span>
                </div>
              )
            })}
          </section>

          {showStats && (
            <section className="card tight">
              <div className="clip-panel-head"><h2>Producția</h2><Link to="/joburi" className="small">Toți pașii</Link></div>
              <div className={`clip-stats${showCost && jobs.length > 0 ? '' : ' single'}`}>
                {showCost && <div className="soft clip-stat"><span>Cost măsurat</span><b>{money(cost)}</b></div>}
                {jobs.length > 0 && <div className="soft clip-stat"><span>Pași</span><b>{jobs.length}</b></div>}
              </div>
              {jobs.slice(0, 8).map((j) => {
                const [l, t] = JOB_STATUS[j.status]
                return (
                  <div key={j.id} className="row-line">
                    <span className="one-line clip-row-text">{describeJob(j).action}</span>
                    <span className="muted small">{money(j.cost_usd)}</span>
                    <span className={`pill pill-${t}`} title={j.error ?? undefined}>{l}</span>
                  </div>
                )
              })}
            </section>
          )}
        </div>
      </div>

      {modal === 'approve' && (
        <Modal title={`Aprobi clipul (${variantName(clip.variant, sb)})?`}
          text="Aprobarea publică singură clipul: pe Instagram (neurotech.group) postarea e publică; pe TikTok rămâne privată cât durează probele. Aprobă doar un clip care poate rămâne public."
          onClose={() => setModal(null)}
          actions={<><button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Înapoi</button><button type="button" className="btn btn-primary" onClick={() => setStatus('approved')}>Aprobă și publică</button></>} />
      )}
      {modal === 'reject' && (
        <Modal title={`Respingi clipul (${variantName(clip.variant, sb)})?`} text="Clipul nu se publică. Poți cere oricând o modificare care face o variantă nouă."
          onClose={() => setModal(null)}
          actions={<><button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Anulează</button><button type="button" className="btn btn-danger" onClick={() => setStatus('rejected')}>Respinge clipul</button></>} />
      )}
    </div>
  )
}

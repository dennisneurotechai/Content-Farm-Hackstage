import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { CLIP_STATUS, EDIT_STATUS, JOB_STATUS, POST_STATUS, aiTag, mediaUrl, money, platformLabel, variantName, when, type Clip as ClipRow, type Edit, type Job, type Post } from '../lib/data'
import { describeJob } from '../lib/jobTitles'
import Modal from '../components/Modal'

type Sibling = ClipRow & { timeline: unknown }

// Clipul (docs/design/ecrane/Clip.dc.html + Aprobare-mobil): variante, aprobă / respinge, modificare prin text, export Premiere, postări.
// Aprobarea = clips.status 'approved' → trigger-ul pune publish.post pe Instagram și TikTok (migrarea 4).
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

  async function sendEdit(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !clip || !prompt.trim()) return
    setBusy(true)
    const { error } = await supabase.from('edits').insert({ clip_id: clip.id, prompt: prompt.trim() })
    setBusy(false)
    if (error) setErr('Modificarea nu s-a trimis: ' + error.message)
    else { setPrompt(''); load() }
  }

  async function exportPremiere() {
    if (!supabase || !clip) return
    setBusy(true)
    const { error } = await supabase.from('jobs').insert({ type: 'montage.export_xml', input: { clip_id: clip.id }, clip_id: clip.id, script_id: clip.script_id })
    setBusy(false)
    if (error) setErr('Exportul nu a pornit: ' + error.message)
    else load()
  }

  if (clip === undefined) return <div className="card"><div className="skeleton" style={{ height: 320 }} /></div>
  if (clip === null) return <section className="card empty"><h2>Clipul nu există</h2><Link to="/clipuri" className="btn btn-secondary">Înapoi la Clipuri</Link></section>

  const url = mediaUrl(clip.video_url)
  const [label, tone] = CLIP_STATUS[clip.status]
  const title = clip.scripts?.storyboard?.title ?? 'Clip'
  const exportJob = jobs.find((j) => j.type === 'montage.export_xml')
  const zip = exportJob?.status === 'done' ? mediaUrl(((exportJob as unknown as { output?: { zip_url?: string; path?: string } }).output?.zip_url) ?? null) : null
  const cost = (scriptCost ?? 0) + jobs.filter((j) => !j.script_id).reduce((t, j) => t + (j.cost_usd ?? 0), 0)

  return (
    <>
      <Link to="/clipuri" className="crumb">Clipuri</Link>
      <div className={`title-row${clip.status === 'draft' && url ? ' multi' : ''}`} style={{ marginTop: 8 }}>
        <div><h1>{title}</h1></div>
        {clip.status === 'draft' && url && (
          <div className="title-actions">
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setModal('reject')}>Respinge</button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setModal('approve')}>Aprobă</button>
          </div>
        )}
      </div>
      {err && <div className="alert alert-error" style={{ marginBottom: 16 }}>{err}</div>}

      <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div style={{ flex: '0 1 360px', display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, width: '100%' }}>
          <div className="player">
            {url ? <video src={url} controls playsInline preload="metadata" /> : (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.85)' }}>Se montează…</div>
            )}
            {aiTag(clip, clip.scripts?.storyboard) && <span className="glass-tag" style={{ top: 14, left: 14 }}>{aiTag(clip, clip.scripts?.storyboard)}</span>}
          </div>
          {siblings.length > 1 && (
            <div className="seg" style={{ display: 'flex' }}>
              {siblings.map((s) => (
                <button key={s.id} type="button" style={{ flex: 1 }} className={s.id === clip.id ? 'on' : ''} onClick={() => nav(`/clipuri/${s.id}`)}>{siblings.length > 3 ? variantName(s.variant, clip.scripts?.storyboard).replace('Varianta ', '') : variantName(s.variant, clip.scripts?.storyboard)}</button>
              ))}
            </div>
          )}
        </div>

        <div style={{ flex: '1 1 440px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card tight">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <span className="muted small one-line" style={{ flex: '1 1 0', fontWeight: 600 }}>{variantName(clip.variant, clip.scripts?.storyboard)} · {when(clip.created_at)}</span>
              <span className={`pill pill-${tone}`}>{label}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
              <div className="soft" style={{ padding: '14px 16px' }}><div className="muted one-line" style={{ fontSize: 12 }}>Cost măsurat</div><div style={{ fontSize: 20, fontWeight: 600, marginTop: 2 }}>{money(cost)}</div></div>
              <div className="soft" style={{ padding: '14px 16px' }}><div className="muted" style={{ fontSize: 12 }}>Joburi</div><div style={{ fontSize: 20, fontWeight: 600, marginTop: 2 }}>{jobs.length}</div></div>
            </div>
          </section>

          <section className="card tight">
            <form onSubmit={sendEdit}>
              <label className="label" htmlFor="ed">Cere o modificare</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input id="ed" className="input" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="De exemplu: taie secundele 3–5" />
                <button type="submit" className="btn btn-tint" style={{ flexShrink: 0 }} disabled={busy || !prompt.trim()}>Trimite</button>
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
                {['Alt hook', 'Fără muzică', 'Subtitrări mai mari'].map((x) => (
                  <button key={x} type="button" className="pill pill-gray chip-btn" onClick={() => setPrompt(x)}>{x}</button>
                ))}
              </div>
            </form>
            {edits.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <div className="muted small" style={{ fontWeight: 600, marginBottom: 2 }}>Istoric</div>
                {edits.map((e) => {
                  const [l, t] = EDIT_STATUS[e.status] ?? [e.status, 'gray']
                  return (
                    <div key={e.id} className="row-line" style={{ flexWrap: 'wrap' }}>
                      <span className="one-line" style={{ flex: '1 1 0', fontSize: 15 }}>„{e.prompt}”</span>
                      {e.result_clip_id && <Link to={`/clipuri/${e.result_clip_id}`} className="small">Vezi varianta</Link>}
                      <span className={`pill pill-${t}`}>{l}</span>
                      {(e.note || e.error) && <div className="muted" style={{ width: '100%', fontSize: 13 }}>{e.error ?? e.note}</div>}
                    </div>
                  )
                })}
              </div>
            )}
            <p className="muted small" style={{ marginTop: 10 }}>Se reface doar pasul atins; modificarea iese ca variantă nouă, originalul rămâne.</p>
          </section>

          <section className="card tight export-row">
            {(() => {
              const working = exportJob?.status === 'queued' || exportJob?.status === 'running'
              return (
                <button type="button" className={`pr-pill${working ? ' working' : ''}`} disabled={busy || working} onClick={exportPremiere} aria-label="Export pentru Premiere" title={working ? 'Se pregătește exportul pentru Premiere' : 'Export pentru Premiere (proiect XML + fișiere)'}>
                  <svg viewBox="0 0 40 40" width="28" height="28" aria-hidden="true"><rect width="40" height="40" rx="9" fill="#00005B" /><text x="20" y="27" textAnchor="middle" fontFamily="-apple-system, 'SF Pro Display', sans-serif" fontWeight="700" fontSize="19" fill="#9999FF">Pr</text></svg>
                </button>
              )
            })()}
            {zip && <a href={zip} className="btn btn-tint btn-sm" download>Pachetul Premiere</a>}
            {url && <a href={url} className="btn btn-secondary btn-sm" download>MP4</a>}
            {exportJob?.status === 'failed' && <span className="pill pill-red" title={exportJob.error ?? undefined}>Exportul a eșuat</span>}
          </section>

          <section className="card tight">
            <h2 style={{ marginBottom: 4 }}>Publicare</h2>
            {posts.length === 0 ? (
              <p className="muted small" style={{ marginTop: 6 }}>{clip.status === 'approved' ? 'Postările pornesc acum: Instagram și TikTok, prin Blotato.' : 'Pornește singură după aprobare: Instagram și TikTok, prin Blotato, cu eticheta AI.'}</p>
            ) : posts.map((p) => {
              const [l, t] = POST_STATUS[p.status]
              return (
                <div key={p.id} className="row-line">
                  <span className="one-line" style={{ flex: '1 1 0' }}>{platformLabel(p.platform)}<span className="muted small"> · {when(p.posted_at ?? p.created_at)}</span></span>
                  {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="small">Vezi postarea</a>}
                  <span className={`pill pill-${t}`} title={p.error ?? undefined}>{l}</span>
                </div>
              )
            })}
          </section>

          {jobs.length > 0 && (
            <section className="card tight">
              <h2 style={{ marginBottom: 4 }}>Joburile clipului</h2>
              {jobs.slice(0, 8).map((j) => {
                const [l, t] = JOB_STATUS[j.status]
                return (
                  <div key={j.id} className="row-line">
                    <span className="one-line" style={{ flex: '1 1 0', fontSize: 14 }}>{describeJob(j).action}</span>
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
        <Modal title={`Aprobi varianta ${clip.variant}?`}
          text="Aprobarea publică singură clipul: pe Instagram (neurotech.group) postarea e publică; pe TikTok rămâne privată cât durează probele. Aprobă doar un clip care poate rămâne public."
          onClose={() => setModal(null)}
          actions={<><button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Înapoi</button><button type="button" className="btn btn-primary" onClick={() => setStatus('approved')}>Aprobă și publică</button></>} />
      )}
      {modal === 'reject' && (
        <Modal title={`Respingi varianta ${clip.variant}?`} text="Clipul nu se publică. Poți cere oricând o modificare care face o variantă nouă."
          onClose={() => setModal(null)}
          actions={<><button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Anulează</button><button type="button" className="btn btn-danger" onClick={() => setStatus('rejected')}>Respinge</button></>} />
      )}
    </>
  )
}

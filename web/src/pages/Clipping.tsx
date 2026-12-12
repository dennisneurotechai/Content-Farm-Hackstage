import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { CLIP_STATUS, JOB_STATUS, mediaUrl, money, when, type Job } from '../lib/data'
import Icon from '../components/Icon'

type ExtractJob = Job & { output: { duration_s?: number; moments?: { script_id: string; title: string }[] } | null }
type Moment = { id: string; storyboard: { title?: string; caption?: string; why?: string; source?: { start_s?: number; end_s?: number }; shots?: { on_screen_text?: string }[] } | null }
type ClipLite = { id: string; script_id: string; variant: string; video_url: string | null; status: 'draft' | 'approved' | 'rejected' }

const MAX = 50 * 1024 * 1024
const mmss = (s?: number) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`)
const STYLE: Record<string, string> = { A: 'Bloc', B: 'Cuvânt cu cuvânt', C: 'Karaoke' }

// Clipping din emisiuni (docs/design/ecrane/Clipping.dc.html, K1 al lui Cristian):
// formularul pune un job `clip.extract` ({ url } sau { file } din media/uploads, plus rights obligatoriu);
// fiecare moment ales devine un script `kind: clipping` cu clipurile A/B/C (subtitrări bloc / cuvânt / karaoke).
export default function Clipping() {
  const [url, setUrl] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [rights, setRights] = useState('')
  const [count, setCount] = useState(7)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)
  const [jobs, setJobs] = useState<ExtractJob[] | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [moments, setMoments] = useState<Moment[]>([])
  const [clips, setClips] = useState<ClipLite[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.from('jobs').select('*').eq('type', 'clip.extract').order('created_at', { ascending: false }).limit(20)
    const list = (data as ExtractJob[]) ?? []
    setJobs(list)
    setOpen((o) => o ?? list[0]?.id ?? null)
  }, [])

  const loadMoments = useCallback(async (jobId: string) => {
    if (!supabase) return
    const s = await supabase.from('scripts').select('id, storyboard').eq('storyboard->source->>job_id', jobId).order('created_at')
    const ms = (s.data as Moment[]) ?? []
    setMoments(ms)
    if (ms.length) {
      const c = await supabase.from('clips').select('id, script_id, variant, video_url, status').in('script_id', ms.map((m) => m.id)).order('variant')
      setClips((c.data as ClipLite[]) ?? [])
    } else setClips([])
  }, [])

  useEffect(() => {
    const sb = supabase
    if (!sb) return
    load()
    const ch = sb.channel('clipping')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clips' }, () => { if (open) loadMoments(open) })
      .subscribe()
    return () => { sb.removeChannel(ch) }
  }, [load, loadMoments, open])

  useEffect(() => { if (open) loadMoments(open) }, [open, loadMoments, jobs])

  const ready = (!!url.trim() !== !!file) && rights.trim().length > 2 && !busy

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !ready) return
    setBusy(true)
    setMsg(null)
    try {
      const input: Record<string, unknown> = { rights: rights.trim(), count }
      if (title.trim()) input.title = title.trim()
      if (file) {
        if (file.size > MAX) throw new Error('fișierul trece de 50 MB; folosește un link')
        const path = `uploads/${Date.now()}-${file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-')}`
        const up = await supabase.storage.from('media').upload(path, file, { contentType: file.type || 'video/mp4' })
        if (up.error) throw up.error
        input.file = path
      } else input.url = url.trim()
      const { data, error } = await supabase.from('jobs').insert({ type: 'clip.extract', provider: 'lab', input }).select('id').single()
      if (error) throw error
      setOpen((data as { id: string }).id)
      setUrl(''); setFile(null); setTitle('')
      setMsg({ kind: 'ok', text: 'Emisiunea e în lucru pe lab: transcriere, momente, tăiere, subtitrări. Clipurile apar aici.' })
      load()
    } catch (er) { setMsg({ kind: 'error', text: 'Nu a pornit: ' + (er as Error).message }) }
    setBusy(false)
  }

  const current = jobs?.find((j) => j.id === open)
  const label = (j: ExtractJob) => (j.input?.title as string) || (j.input?.url as string) || (j.input?.file as string)?.split('/').pop() || 'Emisiune'

  return (
    <>
      <div className="title-row">
        <div><h1>Clipping</h1></div>
      </div>

      <div className="cols" style={{ marginBottom: 24 }}>
        <form className="card col-main" style={{ gap: 16 }} onSubmit={submit}>
          <div>
            <label className="label" htmlFor="yt">Linkul emisiunii</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input id="yt" className="input" type="url" value={url} disabled={!!file} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
              <button type="button" className="btn btn-secondary" style={{ flexShrink: 0 }} onClick={() => fileRef.current?.click()}>{file ? 'Alt fișier' : 'Urcă'}</button>
              <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); setUrl('') }} />
            </div>
            {file && <p className="muted small one-line" style={{ marginTop: 8 }}>{file.name} · {(file.size / 1048576).toFixed(1)} MB <button type="button" className="pill pill-gray" style={{ border: 0, cursor: 'pointer', marginLeft: 6 }} onClick={() => setFile(null)}>Scoate</button></p>}
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ flex: '2 1 240px' }}>
              <label className="label" htmlFor="tt">Titlul <span className="muted" style={{ fontWeight: 400 }}>(opțional)</span></label>
              <input id="tt" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Emisiunea de sâmbătă, episodul 12" />
            </div>
            <div style={{ flex: '1 1 140px' }}>
              <label className="label" htmlFor="ct">Câte momente</label>
              <select id="ct" className="input" value={count} onChange={(e) => setCount(Number(e.target.value))}>{[5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}</select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="rg">Cine deține drepturile</label>
            <input id="rg" className="input" value={rights} onChange={(e) => setRights(e.target.value)} placeholder="Emisiune proprie Neurotech sau materialele organizatorilor" />
            <p className="muted small" style={{ marginTop: 8 }}>Doar conținut pentru care avem drept. Fiecare clip primește trei stiluri de subtitrări: bloc, cuvânt cu cuvânt, karaoke.</p>
          </div>
          {msg && <div className={`alert ${msg.kind === 'error' ? 'alert-error' : 'alert-ok'}`}>{msg.text}</div>}
          <button type="submit" className="btn btn-primary" disabled={!ready}>{busy ? 'Se trimite…' : 'Găsește momentele bune'}</button>
        </form>
        <aside className="card tight col-side">
          <h2 style={{ marginBottom: 6 }}>Ce face sistemul</h2>
          {['Transcrie emisiunea, cu timpi pe cuvânt', 'Alege momentele de 15–60 s: amuzante, tensionate, citate', 'Taie vertical și urmărește fața celui care vorbește', 'Pune subtitrările și eticheta AI', 'Fiecare moment devine un clip de aprobat'].map((t, i) => (
            <div key={t} style={{ display: 'flex', gap: 10, padding: '7px 0', fontSize: 14, color: 'var(--text-2)' }}><b style={{ color: 'var(--royal)' }}>{i + 1}</b>{t}</div>
          ))}
        </aside>
      </div>

      {jobs && jobs.length > 0 && (
        <>
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none', marginBottom: 16 }}>
            {jobs.map((j) => {
              const [l, t] = JOB_STATUS[j.status]
              return (
                <button key={j.id} type="button" onClick={() => setOpen(j.id)} className="card" style={{ border: 0, cursor: 'pointer', textAlign: 'left', padding: '12px 16px', flex: '0 0 260px', boxShadow: j.id === open ? '0 0 0 2px var(--royal), var(--shadow)' : undefined }}>
                  <span className="one-line" style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{label(j)}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                    <span className={`pill pill-${t}`}>{l}</span>
                    <span className="muted one-line" style={{ fontSize: 12 }}>{when(j.created_at)}</span>
                  </span>
                </button>
              )
            })}
          </div>

          {current && (
            <section className="card tight" style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ flex: '1 1 0', minWidth: 0 }}>
                  <h2 className="one-line">{label(current)}</h2>
                  <div className="muted small one-line" style={{ marginTop: 2 }}>
                    {[current.output?.duration_s ? `${Math.round(current.output.duration_s / 60)} min` : null, `${moments.length} momente`, `cost ${money(current.cost_usd)}`].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <span className={`pill pill-${JOB_STATUS[current.status][1]}`}>{current.status === 'running' ? 'Se taie' : JOB_STATUS[current.status][0]}</span>
              </div>
              {current.status === 'failed' && current.error && <div className="alert alert-error" style={{ marginTop: 12 }}>{current.error}</div>}
              {(current.status === 'queued' || current.status === 'running') && <p className="muted small" style={{ marginTop: 10 }}>Transcrierea și tăierea durează câteva minute; momentele apar aici pe rând.</p>}
            </section>
          )}

          <div className="clip-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))' }}>
            {moments.map((m) => {
              const sb = m.storyboard
              const mine = clips.filter((c) => c.script_id === m.id)
              return (
                <article key={m.id} className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="one-line" style={{ flex: '1 1 0', fontSize: 16, fontWeight: 600 }}>{sb?.title ?? 'Moment'}</span>
                    <span className="muted small" style={{ whiteSpace: 'nowrap' }}>{mmss(sb?.source?.start_s)}–{mmss(sb?.source?.end_s)}</span>
                  </div>
                  {sb?.shots?.[0]?.on_screen_text && <div className="soft one-line" style={{ padding: '8px 12px', fontSize: 14 }}>„{sb.shots[0].on_screen_text}”</div>}
                  <div className="strip">
                    {mine.length === 0 && <span className="muted small">Se montează variantele…</span>}
                    {mine.map((c) => (
                      <Link key={c.id} to={`/clipuri/${c.id}`} className="strip-item" style={{ flexBasis: 84 }} title={STYLE[c.variant] ?? c.variant}>
                        {c.video_url && <video src={`${mediaUrl(c.video_url)}#t=1`} muted playsInline preload="metadata" />}
                        <span className="glass-tag" style={{ top: 'auto', bottom: 4, left: 4, padding: '2px 6px', fontSize: 10 }}>{c.variant} · {CLIP_STATUS[c.status][0]}</span>
                      </Link>
                    ))}
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}
      {jobs && jobs.length === 0 && (
        <section className="card empty"><span className="bubble"><Icon name="clip" size={30} /></span><h2 style={{ fontSize: 20 }}>Nicio emisiune încă</h2><p className="muted">Pune un link sau urcă un episod; momentele bune devin clipuri verticale.</p></section>
      )}
    </>
  )
}

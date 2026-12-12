// Clipuri dintr-o emisiune (ruta /clipping, docs/design/ecrane/Clipping.dc.html, K1 al lui Cristian; șablonul din docs/17-interfata.md):
// formularul (coloana principală) pune un job `clip.extract` ({ url } sau { file } urcat în media/uploads, plus rights obligatoriu);
// „Ce face sistemul” stă în coloana laterală de 320 px. Dedesubt: emisiunile procesate (un select când sunt mai multe),
// progresul celei alese și momentele ei; fiecare moment devine un script `kind: clipping` cu variantele lui.
// Citește jobs (clip.extract), scripts și clips, live prin Realtime. Scrie: storage media/uploads și jobs. Stilurile: styles/clipuri.css.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { JOB_STATUS, money, when, type Job, type StoryMeta } from '../lib/data'
import Icon from '../components/Icon'
import MomentCard, { type CardClip } from '../components/MomentCard'
import PageHeader from '../components/PageHeader'
import '../styles/clipuri.css'

type ExtractJob = Job & { output: { duration_s?: number; moments?: { script_id: string; title: string }[] } | null }
type Moment = { id: string; storyboard: StoryMeta | null }
type ClipLite = CardClip & { script_id: string }

// Fișierul urcat direct: cel mult 50 MB; peste, se folosește un link.
const MAX = 50 * 1024 * 1024
// Pașii arătați în coloana laterală.
const STEPS = ['Transcrie emisiunea, cu timpi pe cuvânt', 'Alege momentele de 15–60 s: amuzante, tensionate, citate', 'Taie vertical și urmărește fața celui care vorbește', 'Pune subtitrările și eticheta AI', 'Fiecare moment devine un clip de aprobat']

// Componenta paginii: formularul de pornire, pașii sistemului și emisiunea aleasă cu momentele ei.
export default function Clipping() {
  const [url, setUrl] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [rights, setRights] = useState('')
  const [count, setCount] = useState(7)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)
  const [jobs, setJobs] = useState<ExtractJob[] | null>(null)
  const [params] = useSearchParams()
  const [open, setOpen] = useState<string | null>(params.get('ep'))
  const [preset, setPreset] = useState<'headline' | 'vertical'>('headline')
  const [moments, setMoments] = useState<Moment[]>([])
  const [clips, setClips] = useState<ClipLite[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  // Încarcă ultimele 20 de emisiuni (joburi clip.extract); fără alegere, se deschide cea mai nouă.
  const load = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.from('jobs').select('*').eq('type', 'clip.extract').order('created_at', { ascending: false }).limit(20)
    const list = (data as ExtractJob[]) ?? []
    setJobs(list)
    setOpen((o) => o ?? list[0]?.id ?? null)
  }, [])

  // Încarcă momentele unei emisiuni (scripts cu source.job_id) și variantele lor (clips).
  const loadMoments = useCallback(async (jobId: string) => {
    if (!supabase) return
    const s = await supabase.from('scripts').select('id, storyboard').eq('storyboard->source->>job_id', jobId).order('created_at')
    const ms = (s.data as Moment[]) ?? []
    setMoments(ms)
    if (ms.length) {
      const c = await supabase.from('clips').select('id, script_id, variant, video_url, status, ai_label').in('script_id', ms.map((m) => m.id)).order('variant')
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

  // Pornește o emisiune: urcă fișierul (dacă e cazul) și pune jobul clip.extract.
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !ready) return
    setBusy(true)
    setMsg(null)
    try {
      const input: Record<string, unknown> = { rights: rights.trim(), count, preset }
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
      setMsg({ kind: 'ok', text: 'Emisiunea e în lucru: transcriere, momente, tăiere, subtitrări. Clipurile apar mai jos.' })
      load()
    } catch (er) { setMsg({ kind: 'error', text: 'Nu a pornit: ' + (er as Error).message }) }
    setBusy(false)
  }

  // Emisiunea aleasă; dacă ?ep= nu e printre cele încărcate, cade pe cea mai nouă (selectul arată mereu ce se vede).
  const current = jobs?.find((j) => j.id === open) ?? jobs?.[0]
  const label = (j: ExtractJob) => (j.input?.title as string) || (j.input?.url as string) || (j.input?.file as string)?.split('/').pop() || 'Emisiune'

  return (
    <>
      <PageHeader title="Clipuri dintr-o emisiune" subtitle="Pune un link sau urcă un episod; momentele bune devin clipuri verticale, gata de aprobat." />

      <div className="clipping-layout">
        {/* Coloana principală: formularul. */}
        <form className="card clipping-form" onSubmit={submit}>
          <div>
            <label className="label" htmlFor="yt">Linkul emisiunii</label>
            <div className="clipping-row">
              <input id="yt" className="input" type="url" value={url} disabled={!!file} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
              <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()}>{file ? 'Alt fișier' : 'Urcă fișier'}</button>
              <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); setUrl('') }} />
            </div>
            {file && <p className="clipping-file"><span className="one-line">{file.name} · {(file.size / 1048576).toFixed(1)} MB</span><button type="button" className="pill pill-gray" onClick={() => setFile(null)}>Scoate</button></p>}
          </div>
          <div className="clipping-grid">
            <div>
              <label className="label" htmlFor="tt">Titlul <span className="clipping-opt">(opțional)</span></label>
              <input id="tt" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Emisiunea de sâmbătă, episodul 12" />
            </div>
            <div>
              <label className="label" htmlFor="pr">Formatul</label>
              <select id="pr" className="input" value={preset} onChange={(e) => setPreset(e.target.value as 'headline' | 'vertical')}><option value="headline">Headline 16:9</option><option value="vertical">Vertical 9:16</option></select>
            </div>
            <div>
              <label className="label" htmlFor="ct">Câte momente</label>
              <select id="ct" className="input" value={count} onChange={(e) => setCount(Number(e.target.value))}>{[5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}</select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="rg">Cine deține drepturile</label>
            <input id="rg" className="input" value={rights} onChange={(e) => setRights(e.target.value)} placeholder="Emisiune proprie Neurotech sau materialele organizatorilor" />
            <p className="clipping-help">Doar conținut pentru care avem drept. Headline: banda 16:9 cu titlul sus, pentru emisiuni cu doi oameni. Vertical: 9:16 pe vorbitor, în trei variante (Headline, Signature, Clean).</p>
          </div>
          {msg && <div className={`alert ${msg.kind === 'error' ? 'alert-error' : 'alert-ok'}`} role="status">{msg.text}</div>}
          <button type="submit" className="btn btn-primary" disabled={!ready}>{busy ? 'Se trimite…' : 'Găsește momentele bune'}</button>
        </form>
        {/* Coloana laterală: ce face sistemul, pe pași. */}
        <aside className="card tight clipping-side">
          <h2>Ce face sistemul</h2>
          <ol className="clipping-steps">
            {STEPS.map((t, i) => <li key={t}><b>{i + 1}</b><span>{t}</span></li>)}
          </ol>
        </aside>
      </div>

      {jobs && jobs.length > 0 && (
        <section className="clipping-ep" aria-label="Emisiunile procesate">
          {/* Titlul secțiunii; cu mai multe emisiuni, alegerea se face dintr-un select (fără rând de pastile derulabil). */}
          <div className="clipping-eps-head">
            <h2>{jobs.length > 1 ? 'Emisiunile procesate' : 'Emisiunea procesată'}</h2>
            {jobs.length > 1 && (
              <label className="clipping-ep-pick">
                <span>Emisiunea</span>
                <select className="input" aria-label="Alege emisiunea" value={current?.id ?? ''} onChange={(e) => setOpen(e.target.value)}>
                  {jobs.map((j) => <option key={j.id} value={j.id}>{label(j)} · {JOB_STATUS[j.status][0]} · {when(j.created_at)}</option>)}
                </select>
              </label>
            )}
          </div>

          {current && (() => {
            const running = current.status === 'queued' || current.status === 'running'
            const expected = moments.reduce((t, m) => t + Math.max(clips.filter((c) => c.script_id === m.id && c.status !== 'replaced').length, m.storyboard?.preset === 'headline' ? 1 : 3), 0)
            const ready = clips.filter((c) => c.video_url && c.status !== 'replaced').length
            const steps: [string, boolean][] = [
              ['Transcriere', moments.length > 0 || current.status === 'done'],
              ['Momente alese', moments.length > 0],
              [`Montaj ${expected ? `${ready}/${expected}` : ''}`.trim(), expected > 0 && ready >= expected],
            ]
            const meta = [current.output?.duration_s ? `${Math.round(current.output.duration_s / 60)} min` : null, moments.length ? `${moments.length} ${moments.length === 1 ? 'moment' : 'momente'}` : null, current.cost_usd ? `cost ${money(current.cost_usd)}` : null, when(current.created_at)].filter(Boolean).join(' · ')
            return (
              <section className="card tight ep-head">
                <div className="clipping-ep-top">
                  <div>
                    <h2 className="one-line">{label(current)}</h2>
                    <div className="clipping-ep-meta one-line">{meta}</div>
                  </div>
                  {(() => {
                    const [t, tone] = running ? ['Se taie', 'blue'] : current.status === 'done' && expected > 0 && ready < expected ? ['Se montează', 'blue'] : JOB_STATUS[current.status]
                    return <span className={`pill pill-${tone}`}>{t}</span>
                  })()}
                </div>
                {current.status === 'failed' && current.error ? <div className="alert alert-error">{current.error}</div> : (
                  <div className="ep-steps">
                    {steps.map(([t, ok], i) => {
                      const active = !ok && (i === 0 || steps[i - 1][1])
                      return <span key={t} className={ok ? 'ok' : active ? 'now' : ''}>{ok ? <Icon name="check" size={13} /> : <b>{i + 1}</b>}{t}</span>
                    })}
                  </div>
                )}
              </section>
            )
          })()}

          <div className="moments">
            {moments.length === 0 && current && (current.status === 'queued' || current.status === 'running') && [0, 1].map((i) => <div key={i} className="skeleton shimmer clip-skel" />)}
            {moments.map((m) => <MomentCard key={m.id} sb={m.storyboard} clips={clips.filter((c) => c.script_id === m.id)} expected={m.storyboard?.preset === 'headline' ? ['A'] : ['A', 'B', 'C']} />)}
          </div>
        </section>
      )}
      {jobs && jobs.length === 0 && (
        <section className="card empty"><span className="bubble"><Icon name="clip" size={30} /></span><h2>Nicio emisiune încă</h2><p className="muted">Pune un link sau urcă un episod; momentele bune devin clipuri verticale.</p></section>
      )}
    </>
  )
}

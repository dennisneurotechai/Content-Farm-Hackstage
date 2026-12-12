import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { CUT, KIND, POST_STATUS, briefStage, initialsOf, mediaUrl, modelLabel, money, platformLabel, type Brief, type Job, type Post, type Progress, type ScriptFull } from '../lib/data'
import Modal from '../components/Modal'
import Icon from '../components/Icon'

type Face = { id: string; name: string; sheet_url: string | null }
type ClipLite = { id: string; variant: string; video_url: string | null; status: string }
type StepState = 'done' | 'active' | 'todo' | 'fail'

const sum = (js: Job[], pred: (j: Job) => boolean) => js.filter(pred).reduce((t, j) => t + (j.cost_usd ?? 0), 0)

const STEP_LABEL: Record<StepState, [string, string]> = { done: ['Gata', 'green'], active: ['În lucru', 'blue'], todo: ['Urmează', 'gray'], fail: ['Oprit', 'red'] }

function Step({ n, title, state, cost, last, children }: { n: number; title: string; state: StepState; cost?: number | null; last?: boolean; children?: ReactNode }) {
  return (
    <div className="story-step">
      <div className="story-rail">
        <span className={`story-dot ${state === 'done' ? 'done' : state === 'active' ? 'active' : state === 'fail' ? 'fail' : ''}`}>{state === 'done' ? <Icon name="check" size={16} /> : n}</span>
        {!last && <span className="story-line" />}
      </div>
      <div className="story-body">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 32 }}>
          <span className="one-line" style={{ flex: '1 1 0', fontSize: 16, fontWeight: 600 }}>{title}</span>
          {cost != null && <span className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{money(cost)}</span>}
          <span className={`pill pill-${STEP_LABEL[state][1]}`}>{STEP_LABEL[state][0]}</span>
        </div>
        {children && <div style={{ marginTop: 10 }}>{children}</div>}
      </div>
    </div>
  )
}

// Ecranul unui brief (feedback Dennis 13–14): rezumatul eficient sus, apoi producția ca storyline pe pași:
// Storyboard → Cadre-cheie → Video pe cadru → Montaj final → Publicare, fiecare cu starea, imaginile și costul lui.
export default function Storyboard() {
  const { id } = useParams()
  const [brief, setBrief] = useState<Brief | null>(null)
  const [script, setScript] = useState<ScriptFull | null | undefined>(undefined)
  const [progress, setProgress] = useState<Progress[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [clips, setClips] = useState<ClipLite[]>([])
  const [posts, setPosts] = useState<Post[]>([])
  const [faces, setFaces] = useState<Face[]>([])
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase || !id) return
    const [b, s] = await Promise.all([
      supabase.from('briefs').select('*').eq('id', id).maybeSingle(),
      supabase.from('scripts').select('id, brief_id, status, storyboard, created_at, updated_at').eq('brief_id', id).order('created_at', { ascending: false }).limit(1),
    ])
    const br = (b.data as Brief) ?? null
    setBrief(br)
    const ids = (br?.cast ?? []).map((c) => c.avatar_id).filter(Boolean)
    if (ids.length) supabase.from('avatars').select('id, name, sheet_url').in('id', ids).then(({ data }) => setFaces((data as Face[]) ?? []))
    const sc = ((s.data as ScriptFull[]) ?? [])[0] ?? null
    setScript(sc)
    if (!sc) return
    const [p, j, c] = await Promise.all([
      supabase.from('script_progress').select('*').eq('script_id', sc.id).order('shot_index'),
      supabase.from('jobs').select('*').eq('script_id', sc.id).order('created_at', { ascending: false }).limit(300),
      supabase.from('clips').select('id, variant, video_url, status').eq('script_id', sc.id).order('variant'),
    ])
    setProgress((p.data as Progress[]) ?? [])
    setJobs((j.data as Job[]) ?? [])
    const cl = (c.data as ClipLite[]) ?? []
    setClips(cl)
    if (cl.length) {
      const ps = await supabase.from('posts').select('*').in('clip_id', cl.map((x) => x.id)).order('created_at', { ascending: false })
      setPosts((ps.data as Post[]) ?? [])
    } else setPosts([])
  }, [id])

  useEffect(() => {
    const sb = supabase
    if (!sb) return
    load()
    const ch = sb.channel('brief-' + id)
    for (const t of ['scripts', 'jobs', 'clips', 'posts']) ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => load())
    ch.subscribe()
    const t = setInterval(load, 15000)
    return () => { clearInterval(t); sb.removeChannel(ch) }
  }, [id, load])

  async function approve() {
    if (!supabase || !script) return
    setConfirm(false)
    const { error } = await supabase.from('scripts').update({ status: 'approved' }).eq('id', script.id).eq('status', 'draft')
    if (error) setErr('Nu s-a aprobat: ' + error.message)
    else load()
  }

  if (script === undefined) return <div className="card"><div className="skeleton" style={{ height: 240 }} /></div>

  const sb = script?.storyboard
  const shots = sb?.shots ?? []
  const st = script?.status ?? ''
  const prog = new Map(progress.map((p) => [p.shot_index, p]))
  const stage = brief ? briefStage(brief, script ?? undefined, clips.some((c) => c.video_url)) : null
  const est = sb?.est_cost_usd ?? shots.reduce((t, s) => t + (s.route?.est_cost_usd ?? 0), 0)
  const real = progress[0]?.script_cost_usd ?? jobs.reduce((t, j) => t + (j.cost_usd ?? 0), 0)
  const byId = new Map(faces.map((f) => [f.id, f]))

  // Starea fiecărui pas, din status și din joburi.
  const kfDone = progress.filter((p) => p.keyframe_status === 'done').length
  const vDone = progress.filter((p) => p.video_status === 'done').length
  const anyFail = (k: 'keyframe_status' | 'video_status') => progress.some((p) => p[k] === 'failed')
  const montageJobs = jobs.filter((j) => j.type.startsWith('montage.') || j.type === 'sfx.generate')
  const s1: StepState = st === 'draft' ? 'active' : st === 'hold' || st === 'failed' ? 'fail' : script ? 'done' : 'todo'
  const s2: StepState = !shots.length || st === 'draft' ? 'todo' : kfDone === shots.length ? 'done' : anyFail('keyframe_status') ? 'fail' : kfDone || st === 'keyframes' ? 'active' : 'todo'
  const s3: StepState = !shots.length || st === 'draft' ? 'todo' : vDone === shots.length ? 'done' : anyFail('video_status') ? 'fail' : vDone || st === 'videos' ? 'active' : 'todo'
  const s4: StepState = clips.some((c) => c.video_url) ? 'done' : montageJobs.some((j) => j.status === 'failed') ? 'fail' : montageJobs.length || st === 'montage' ? 'active' : 'todo'
  const s5: StepState = posts.some((p) => p.status === 'published') ? 'done' : posts.some((p) => p.status === 'failed') ? 'fail' : posts.length || clips.some((c) => c.status === 'approved') ? 'active' : 'todo'
  return (
    <>
      <Link to="/briefuri" className="crumb">Brief-uri</Link>
      <div className="title-row" style={{ marginTop: 8 }}>
        <div><h1>{sb?.title || brief?.subject || 'Brief'}</h1></div>
        {st === 'draft' && <div className="title-actions"><button type="button" className="btn btn-primary" onClick={() => setConfirm(true)}>Aprobă</button></div>}
      </div>
      {err && <div className="alert alert-error" style={{ marginBottom: 16 }}>{err}</div>}

      {brief && (
        <section className="card tight" style={{ marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'nowrap', overflow: 'hidden', flex: '1 1 260px', minWidth: 0 }}>
              {stage && <span className={`pill pill-${st === 'hold' ? 'amber' : stage[1]}`}>{st === 'hold' ? 'Oprit de om' : stage[0]}</span>}
              <span className="pill pill-gray">{brief.goal === 'tickets' ? 'Vânzare de bilete' : 'Lansare de piesă'}</span>
              {brief.theme && <span className="pill pill-gray one-line" style={{ minWidth: 0 }}>{brief.theme}</span>}
            </div>
            <span style={{ fontSize: 14, whiteSpace: 'nowrap' }}><span className="muted">Cost </span><b>{money(real)}</b><span className="muted"> din {money(est)} estimat</span></span>
          </div>
          <p className="one-line" style={{ fontSize: 15, color: 'var(--text-2)' }}>{brief.subject}</p>
          {(brief.cast ?? []).length > 0 && (
            <div style={{ display: 'flex', gap: 16, overflowX: 'auto', scrollbarWidth: 'none' }}>
              {brief.cast.map((c) => {
                const f = byId.get(c.avatar_id)
                const src = mediaUrl(f?.sheet_url ?? null)
                return (
                  <div key={c.avatar_id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, maxWidth: 260 }}>
                    {src ? <img src={src} alt={f?.name} className="face" style={{ width: 40, height: 40 }} /> : <span className="initials" style={{ width: 40, height: 40, fontSize: 13 }}>{initialsOf(f?.name ?? '?')}</span>}
                    <span style={{ minWidth: 0 }}>
                      <span className="one-line" style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{f?.name ?? 'Avatar'}</span>
                      <span className="one-line muted" style={{ display: 'block', fontSize: 12 }}>{c.role || (c.presence === 'all' ? 'În toate cadrele' : c.presence === 'once' ? 'O dată' : 'Ocazional')}</span>
                    </span>
                  </div>
                )
              })}
            </div>
          )}
          <Link to={`/briefuri/${id}/detalii`} className="small">Detaliile brief-ului</Link>
        </section>
      )}

      {!script ? (
        <section className="card empty">
          <span className="bubble"><Icon name="doc" size={30} /></span>
          <h2 style={{ fontSize: 20 }}>{stage?.[0] ?? 'Se scrie'}</h2>
          <p className="muted">{brief?.status === 'failed' ? 'Scenariul nu s-a putut scrie.' : 'Claude scrie storyboard-ul; apare aici în câteva minute.'}</p>
        </section>
      ) : (
        <section className="card" style={{ paddingBottom: 8 }}>
          <div className="story">
            <Step n={1} title={`Storyboard · ${shots.length} cadre`} state={s1} cost={sum(jobs, (j) => j.type === 'script.write')}>
              {st === 'hold' && <div className="alert" style={{ background: 'rgba(196,120,0,0.1)', color: '#8a5300' }}>Oprit de om înainte de producție.</div>}
              {st === 'draft' && <p className="muted small">Verifică cadrele de mai jos, apoi „Aprobă”; producția pornește singură.</p>}
            </Step>
            <Step n={2} title={`Cadre-cheie · ${kfDone} din ${shots.length}`} state={s2} cost={sum(jobs, (j) => ['keyframe', 'image.t2i', 'image.edit'].includes(j.type))}>
              {kfDone > 0 && <div className="strip">{progress.filter((p) => p.keyframe_url).map((p) => <a key={p.shot_index} href={p.keyframe_url!} target="_blank" rel="noreferrer" className="strip-item"><img src={p.keyframe_url!} alt={`Cadrul ${p.shot_index}`} loading="lazy" /></a>)}</div>}
            </Step>
            <Step n={3} title={`Video pe cadru · ${vDone} din ${shots.length}`} state={s3} cost={sum(jobs, (j) => j.type === 'video.generate')}>
              {vDone > 0 && <div className="strip">{progress.filter((p) => p.video_url).map((p) => (
                <a key={p.shot_index} href={p.video_url!} target="_blank" rel="noreferrer" className="strip-item">
                  {p.keyframe_url ? <img src={p.keyframe_url} alt={`Video, cadrul ${p.shot_index}`} loading="lazy" /> : <video src={`${p.video_url}#t=0.5`} muted playsInline preload="metadata" />}
                  <span className="glass-tag" style={{ top: 'auto', bottom: 4, left: 4, padding: '2px 6px', fontSize: 10 }}>{modelLabel(p.video_model).replace('Seedance ', 'S').replace('Veo 3.1', 'Veo')}</span>
                </a>
              ))}</div>}
            </Step>
            <Step n={4} title={`Montaj final${clips.length ? ` · ${clips.length} variante` : ''}`} state={s4} cost={sum(jobs, (j) => j.type.startsWith('montage.') || j.type === 'sfx.generate')}>
              {clips.length > 0 && <div className="strip">{clips.map((c) => (
                <Link key={c.id} to={`/clipuri/${c.id}`} className="strip-item" style={{ flexBasis: 80 }}>
                  {c.video_url ? <video src={`${mediaUrl(c.video_url)}#t=0.5`} muted playsInline preload="metadata" /> : null}
                  <span className="glass-tag" style={{ top: 'auto', bottom: 4, left: 4, padding: '2px 6px', fontSize: 10 }}>{c.variant}</span>
                </Link>
              ))}</div>}
            </Step>
            <Step n={5} title="Publicare" state={s5} last>
              {posts.length > 0 ? posts.map((p) => {
                const [l, t] = POST_STATUS[p.status]
                return (
                  <div key={p.id} className="row-line">
                    <span className="one-line" style={{ flex: '1 1 0' }}>{platformLabel(p.platform)}</span>
                    {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="small">Vezi</a>}
                    <span className={`pill pill-${t}`}>{l}</span>
                  </div>
                )
              }) : <p className="muted small">Pornește singură când aprobi un clip.</p>}
            </Step>
          </div>
        </section>
      )}

      {shots.length > 0 && (
        <details className="card tight" style={{ marginTop: 20 }} open={st === 'draft'}>
          <summary style={{ cursor: 'pointer', fontSize: 17, fontWeight: 600 }}>Cadrele · {shots.length}</summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0, marginTop: 8 }}>
            {shots.map((s) => {
              const p = prog.get(s.index)
              return (
                <div key={s.index} className="row-line" style={{ alignItems: 'flex-start', gap: 14 }}>
                  <div className="strip-item" style={{ flexBasis: 56 }}>{p?.keyframe_url && <img src={p.keyframe_url} alt={`Cadrul ${s.index}`} loading="lazy" />}<span className="shot-num">{s.index}</span></div>
                  <div style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{s.action || `Cadrul ${s.index}`}</div>
                    <div className="one-line muted" style={{ fontSize: 12 }}>{[KIND[s.kind ?? ''] ?? s.kind, s.duration_s ? `${s.duration_s} s` : null, s.cut_in ? CUT[s.cut_in.type] ?? s.cut_in.type : null, `${modelLabel(p?.video_model ?? s.route?.model)} · ${money(p?.video_cost_usd ?? s.route?.est_cost_usd)}`].filter(Boolean).join(' · ')}</div>
                    {(s.dialogue ?? []).map((d, i) => <div key={i} style={{ fontSize: 14, color: 'var(--text-2)' }}>„{d.line}”</div>)}
                    {p?.error && <div className="alert alert-error" style={{ fontSize: 13 }}>{p.error}</div>}
                  </div>
                </div>
              )
            })}
          </div>
        </details>
      )}

      {confirm && (
        <Modal title="Pornești producția?" text={`${shots.length} cadre. Cost video estimat ${money(est)}; cel real se scrie la fiecare job.`}
          onClose={() => setConfirm(false)}
          actions={<><button type="button" className="btn btn-secondary" onClick={() => setConfirm(false)}>Înapoi</button><button type="button" className="btn btn-primary" onClick={approve}>Pornește</button></>} />
      )}
    </>
  )
}

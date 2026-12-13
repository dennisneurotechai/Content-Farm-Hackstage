// Pagina /briefuri/:id: producția unui brief, pas cu pas. Deschisă din lista Brief-uri și din Scurtmetraj.
// Citește briefs, scripts, script_progress, jobs, clips, posts, avatars (Realtime + interogare la 15 s); scrie doar aprobarea storyboard-ului (scripts.status).
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { CUT, KIND, POST_STATUS, briefStage, goalLabel, initialsOf, isVerified, mediaUrl, modelLabel, money, platformLabel, type Brief, type Job, type Post, type Progress, type ScriptFull } from '../lib/data'
import VerifiedBadge from '../components/VerifiedBadge'
import Modal from '../components/Modal'
import { Img, LazyVideo } from '../components/Media'
import Icon from '../components/Icon'
import { useGallery, type GalleryItem } from '../components/Gallery'
import PageHeader from '../components/PageHeader'
import '../styles/briefuri.css'

type Face = { id: string; name: string; sheet_url: string | null; kind: string; consent: unknown }
type ClipLite = { id: string; variant: string; video_url: string | null; status: string }
type StepState = 'done' | 'active' | 'todo' | 'fail'

const sum = (js: Job[], pred: (j: Job) => boolean) => js.filter(pred).reduce((t, j) => t + (j.cost_usd ?? 0), 0)

const STEP_LABEL: Record<StepState, [string, string]> = { done: ['Gata', 'green'], active: ['În lucru', 'blue'], todo: ['Urmează', 'gray'], fail: ['Oprit', 'red'] }

// Un pas al producției: bulina cu numărul (sau bifa), linia spre pasul următor, titlul, costul, starea și conținutul pasului (miniaturi, note).
function Step({ n, title, state, cost, last, children }: { n: number; title: string; state: StepState; cost?: number | null; last?: boolean; children?: ReactNode }) {
  return (
    <li className="story-step">
      <div className="story-rail" aria-hidden="true">
        <span className={`story-dot ${state === 'done' ? 'done' : state === 'active' ? 'active' : state === 'fail' ? 'fail' : ''}`}>{state === 'done' ? <Icon name="check" size={16} /> : n}</span>
        {!last && <span className="story-line" />}
      </div>
      <div className="story-body">
        <div className="bf-step-head">
          <span className="one-line">{title}</span>
          {cost != null && <span className="bf-step-cost">{money(cost)}</span>}
          <span className={`pill pill-${STEP_LABEL[state][1]}`}>{STEP_LABEL[state][0]}</span>
        </div>
        {children && <div className="bf-step-body">{children}</div>}
      </div>
    </li>
  )
}

// Ecranul unui brief (feedback Dennis 13–14, șablonul din docs/17-interfata.md): antetul cu starea, scopul și costul, rezumatul,
// apoi producția ca listă verticală de pași:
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
  const gallery = useGallery()   // galeria pe tot ecranul, cu săgeți (cadre-cheie și video pe cadru)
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
    if (ids.length) supabase.from('avatars').select('id, name, sheet_url, kind, consent').in('id', ids).then(({ data }) => setFaces((data as Face[]) ?? []))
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

  // Cadrele cu oameni reali așteaptă aprobarea omului înainte de animare (status 'hold' + cadrele-cheie gata).
  async function approveKeyframes() {
    if (!supabase || !script) return
    const { error } = await supabase.from('scripts')
      .update({ status: 'keyframes', storyboard: { ...script.storyboard, keyframes_approved: true } })
      .eq('id', script.id).eq('status', 'hold')
    if (error) setErr('Cadrele-cheie nu s-au aprobat: ' + error.message)
    else load()
  }

  if (script === undefined) return <div className="card"><div className="skeleton bf-skel-lg" /></div>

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
  // Listele galeriei: cadrele-cheie și clipurile pe cadru, în ordinea cadrelor, cu acțiunea drept legendă
  const capOf = (i: number) => { const a = shots.find((s) => s.index === i)?.action; return a ? `Cadrul ${i} · ${a}` : `Cadrul ${i}` }
  const kfItems: GalleryItem[] = progress.filter((p) => p.keyframe_url).map((p) => ({ src: p.keyframe_url!, alt: capOf(p.shot_index) }))
  const vItems: GalleryItem[] = progress.filter((p) => p.video_url).map((p) => ({ src: p.video_url!, alt: capOf(p.shot_index), video: true }))
  const openKf = (shot: number) => gallery.open(kfItems, kfItems.findIndex((x) => x.src === prog.get(shot)?.keyframe_url))
  const vDone = progress.filter((p) => p.video_status === 'done').length
  const anyFail = (k: 'keyframe_status' | 'video_status') => progress.some((p) => p[k] === 'failed')
  const montageJobs = jobs.filter((j) => j.type.startsWith('montage.') || j.type === 'sfx.generate')
  const kfWait = st === 'hold' && shots.length > 0 && kfDone === shots.length   // cadrele-cheie gata, așteaptă omul
  const s1: StepState = st === 'draft' ? 'active' : (st === 'hold' && !kfWait) || st === 'failed' ? 'fail' : script ? 'done' : 'todo'
  const s2: StepState = !shots.length || st === 'draft' ? 'todo' : kfDone === shots.length ? 'done' : anyFail('keyframe_status') ? 'fail' : kfDone || st === 'keyframes' ? 'active' : 'todo'
  const s3: StepState = !shots.length || st === 'draft' ? 'todo' : vDone === shots.length ? 'done' : anyFail('video_status') ? 'fail' : vDone || st === 'videos' ? 'active' : 'todo'
  const s4: StepState = clips.some((c) => c.video_url) ? 'done' : montageJobs.some((j) => j.status === 'failed') ? 'fail' : montageJobs.length || st === 'montage' ? 'active' : 'todo'
  const s5: StepState = posts.some((p) => p.status === 'published') ? 'done' : posts.some((p) => p.status === 'failed') ? 'fail' : posts.length || clips.some((c) => c.status === 'approved') ? 'active' : 'todo'
  const stagePill = stage && <span className={`pill pill-${st === 'hold' ? 'amber' : stage[1]}`}>{kfWait ? 'Cadre-cheie de aprobat' : st === 'hold' ? 'Oprit de om' : stage[0]}</span>

  return (
    <>
      {/* Antetul: titlul clipului; sub el starea, scopul și costul; acțiunile: detaliile și „Aprobă” cât timp storyboard-ul așteaptă aprobarea. */}
      <PageHeader
        title={sb?.title || brief?.subject || 'Brief'}
        meta={brief && <>
          {stagePill}
          <span className="pill pill-gray">{goalLabel(brief)}</span>
          <span className="bf-cost">Cost <b>{money(real)}</b> din {money(est)} estimat</span>
        </>}
        subtitle="Producția clipului, pas cu pas, de la storyboard la publicare."
        actions={brief && <>
          <Link to={`/briefuri/${id}/detalii`} className="btn btn-secondary"><Icon name="doc" size={16} />Detaliile brief-ului</Link>
          {st === 'draft' && <button type="button" className="btn btn-primary" onClick={() => setConfirm(true)}><Icon name="check" size={16} />Aprobă</button>}
        </>} />
      {err && <div className="alert alert-error bf-alert">{err}</div>}

      {/* Rezumatul: ideea (două rânduri) și distribuția cu fețele avatarelor. */}
      {brief && (
        <section className="card tight bf-summary">
          <p className="bf-idea">{brief.subject}</p>
          {(brief.cast ?? []).length > 0 && (
            <div className="bf-faces">
              {brief.cast.map((c) => {
                const f = byId.get(c.avatar_id)
                const src = mediaUrl(f?.sheet_url ?? null)
                return (
                  <div key={c.avatar_id} className="bf-face">
                    {src ? <Img src={src} alt={f?.name ?? 'Avatar'} className="face" width={40} height={40} /> : <span className="initials">{initialsOf(f?.name ?? '?')}</span>}
                    <span>
                      <b className="bf-name-row"><span className="one-line">{f?.name ?? 'Avatar'}</span>{isVerified(f) && <VerifiedBadge size={16} />}</b>
                      <small className="one-line">{c.role || (c.presence === 'all' ? 'În toate cadrele' : c.presence === 'once' ? 'O dată' : 'Ocazional')}</small>
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {!brief && !script ? (
        <section className="card empty bf-empty">
          <span className="bubble"><Icon name="doc" size={30} /></span>
          <h2>Brief-ul nu există</h2>
          <p className="muted">Poate a fost șters. Întoarce-te la lista de brief-uri.</p>
        </section>
      ) : !script ? (
        <section className="card empty bf-empty">
          <span className="bubble"><Icon name="doc" size={30} /></span>
          <h2>{stage?.[0] ?? 'Se scrie'}</h2>
          <p className="muted">{brief?.status === 'failed' ? 'Scenariul nu s-a putut scrie.' : 'Sistemul scrie storyboard-ul; apare aici în câteva minute.'}</p>
        </section>
      ) : (
        // Pașii producției, de sus în jos; miniaturile fiecărui pas în aceeași grilă regulată.
        <section className="card bf-flow">
          <ol className="story">
            <Step n={1} title={`Storyboard · ${shots.length} cadre`} state={s1} cost={sum(jobs, (j) => j.type === 'script.write')}>
              {st === 'hold' && !kfWait && <div className="alert bf-hold">Oprit de om înainte de producție.</div>}
              {st === 'draft' && <p className="muted small">Verifică cadrele de mai jos, apoi „Aprobă”; producția pornește singură.</p>}
            </Step>
            <Step n={2} title={`Cadre-cheie · ${kfDone} din ${shots.length}`} state={s2} cost={sum(jobs, (j) => ['keyframe', 'keyframe.pro', 'image.t2i', 'image.edit'].includes(j.type))}>
              {kfDone > 0 && <div className="bf-thumbs">{progress.filter((p) => p.keyframe_url).map((p) => (
                <a key={p.shot_index} href={p.keyframe_url!} className="bf-thumb" aria-label={`Cadrul-cheie ${p.shot_index}, pe tot ecranul`} onClick={(e) => { e.preventDefault(); openKf(p.shot_index) }}>
                  <Img src={p.keyframe_url!} alt={`Cadrul ${p.shot_index}`} />
                  <span className="bf-tag">{p.shot_index}</span>
                </a>
              ))}</div>}
              {kfWait && (
                <div className="bf-kf-approve">
                  <p className="muted small">Verifică fața și obiectele în fiecare cadru. După aprobare pornesc animarea, replicile și montajul.</p>
                  <button type="button" className="btn btn-primary" onClick={approveKeyframes}><Icon name="check" size={16} />Aprobă cadrele-cheie</button>
                </div>
              )}
            </Step>
            <Step n={3} title={`Video pe cadru · ${vDone} din ${shots.length}`} state={s3} cost={sum(jobs, (j) => j.type === 'video.generate' || j.type === 'talk.generate')}>
              {vDone > 0 && <div className="bf-thumbs">{progress.filter((p) => p.video_url).map((p) => (
                <a key={p.shot_index} href={p.video_url!} className="bf-thumb" aria-label={`Video, cadrul ${p.shot_index}, pe tot ecranul`} onClick={(e) => { e.preventDefault(); gallery.open(vItems, vItems.findIndex((x) => x.src === p.video_url)) }}>
                  {p.keyframe_url ? <Img src={p.keyframe_url} alt={`Video, cadrul ${p.shot_index}`} /> : <LazyVideo src={`${p.video_url}#t=0.5`} />}
                  <span className="bf-tag">{p.shot_index}</span>
                  <span className="bf-play"><Icon name="play" size={12} /></span>
                </a>
              ))}</div>}
            </Step>
            <Step n={4} title={`Montaj final${clips.length ? ` · ${clips.length} variante` : ''}`} state={s4} cost={sum(jobs, (j) => j.type.startsWith('montage.') || j.type === 'sfx.generate')}>
              {clips.length > 0 && <div className="bf-thumbs">{clips.map((c) => (
                <Link key={c.id} to={`/clipuri/${c.id}`} className="bf-thumb" aria-label={`Varianta ${c.variant}`}>
                  {c.video_url ? <LazyVideo src={`${mediaUrl(c.video_url)}#t=0.5`} /> : null}
                  <span className="bf-tag">{c.variant}</span>
                  <span className="bf-play"><Icon name="play" size={12} /></span>
                </Link>
              ))}</div>}
            </Step>
            <Step n={5} title="Publicare" state={s5} last>
              {posts.length > 0 ? <div className="bf-people">{posts.map((p) => {
                const [l, t] = POST_STATUS[p.status]
                return (
                  <div key={p.id} className="row-line">
                    <span className="one-line bf-cast-name">{platformLabel(p.platform)}</span>
                    {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="small">Vezi postarea</a>}
                    <span className={`pill pill-${t}`}>{l}</span>
                  </div>
                )
              })}</div> : <p className="muted small">Pornește singură când aprobi un clip.</p>}
            </Step>
          </ol>
        </section>
      )}

      {/* Cadrele storyboard-ului, desfășurate cât timp așteaptă aprobarea. */}
      {shots.length > 0 && (
        <details className="card tight bf-shots" open={st === 'draft'}>
          <summary>Cadrele · {shots.length}</summary>
          <div className="bf-shots-list">
            {shots.map((s) => {
              const p = prog.get(s.index)
              return (
                <div key={s.index} className="row-line bf-shot">
                  {p?.keyframe_url
                    ? <a href={p.keyframe_url} className="bf-thumb" aria-label={`Cadrul ${s.index}, pe tot ecranul`} onClick={(e) => { e.preventDefault(); openKf(s.index) }}><Img src={p.keyframe_url} alt={`Cadrul ${s.index}`} /><span className="bf-tag">{s.index}</span></a>
                    : <div className="bf-thumb"><span className="bf-tag">{s.index}</span></div>}
                  <div className="bf-shot-body">
                    <b>{s.action || `Cadrul ${s.index}`}</b>
                    <small className="one-line">{[KIND[s.kind ?? ''] ?? s.kind, s.duration_s ? `${s.duration_s} s` : null, s.cut_in ? CUT[s.cut_in.type] ?? s.cut_in.type : null, modelLabel(p?.video_model ?? s.route?.model), (p?.video_cost_usd ?? s.route?.est_cost_usd) != null ? money(p?.video_cost_usd ?? s.route?.est_cost_usd) : null].filter(Boolean).join(' · ')}</small>
                    {(s.dialogue ?? []).map((d, i) => <q key={i}>{d.line}</q>)}
                    {p?.error && <div className="alert alert-error">{p.error}</div>}
                  </div>
                </div>
              )
            })}
          </div>
        </details>
      )}

      {confirm && (
        <Modal title="Pornești producția?" text={`${shots.length} cadre. Cost video estimat ${money(est)}; costul real se scrie la fiecare pas.`}
          onClose={() => setConfirm(false)}
          actions={<><button type="button" className="btn btn-secondary" onClick={() => setConfirm(false)}><Icon name="back" size={16} />Înapoi</button><button type="button" className="btn btn-primary" onClick={approve}><Icon name="play" size={16} />Pornește</button></>} />
      )}
      {gallery.node}
    </>
  )
}

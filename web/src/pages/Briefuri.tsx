// Pagina /briefuri: lista brief-urilor ca o galerie de carduri vizuale, din aceeași familie cu Avatare și Trenduri.
// Folosită din meniul principal. Doar citește din Supabase (briefs, scripts, script_progress, clips, posts, avatars); nu scrie nimic.
// Așezarea: PageHeader, un rând de control (căutare + filtrul de stare), brief-ul care contează acum ca un card mare
// (coperta 2/3 + detaliile), apoi celelalte în grilă de carduri egale. Stilurile: web/src/styles/briefuri.css (prefixul `bf-`).
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type RefObject } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { briefStage, goalLabel, initialsOf, isVerified, mediaUrl, when, type Brief, type Tone } from '../lib/data'
import { Img, POSTER_AT_S, VideoCover } from '../components/Media'
import VerifiedBadge from '../components/VerifiedBadge'
import Icon, { type IconName } from '../components/Icon'
import Pager, { paged } from '../components/Pager'
import { useSticky } from '../lib/cache'
import FilterBar from '../components/FilterBar'
import PageHeader from '../components/PageHeader'
import Toolbar from '../components/Toolbar'
import '../styles/briefuri.css'

// ───── Formele rândurilor citite (doar coloanele folosite; numele verificate în supabase/migrations) ─────
type ScriptRow = { id: string; brief_id: string | null; status: string; created_at: string; title?: string | null; hook?: string | null }
type ProgRow = { script_id: string; shot_index: number; keyframe_status: string | null; keyframe_url: string | null; video_status: string | null }
type ClipRow = { id: string; script_id: string; video_url: string | null; status: string; created_at: string }
type PostRow = { clip_id: string; status: string }
const STEP_WORD: Record<StepState, string> = { done: 'gata', active: 'în lucru', todo: 'urmează', fail: 'oprit' }   // starea pasului, în cuvinte
type Face = { id: string; name: string; sheet_url: string | null; kind: string; consent: unknown }

// Coperta unui brief: clipul montat, altfel primul cadru-cheie, altfel poza avatarului, altfel nimic (placeholder cu titlul).
// La video, `poster` e cadrul-cheie, folosit doar ca fundal estompat pe cardul mare (coperta e cadrul clipului de la 0,5 s, mereu același).
type Cover = { kind: 'video'; url: string; poster: string | null } | { kind: 'image'; url: string } | { kind: 'none' }
// Starea fiecăruia dintre cei 5 pași, cu aceleași reguli ca lista de pași din Storyboard.tsx (gata, în lucru, urmează, oprit).
type StepState = 'done' | 'active' | 'todo' | 'fail'
// Progresul producției: starea fiecărui pas și dacă oprirea e a unui om (hold, chihlimbar) sau o eroare (roșu).
type Progress = { steps: StepState[]; hold: boolean }
// Cifrele cardului mare: cadre-cheie gata din total, video-uri gata, variantele de clip montate.
type Counts = { shots: number; kf: number; vd: number; clips: number }
type Row = { b: Brief; s?: ScriptRow; clip: boolean; cover: Cover; faces: Face[]; prog: Progress; n: Counts }
type Filter = 'all' | 'review' | 'work' | 'failed'

const STEPS = ['Storyboard', 'Cadre', 'Video', 'Montaj', 'Publicat'] as const   // pașii producției, în ordine
const REVIEW = new Set(['Storyboard de aprobat', 'Clip montat'])                  // stările care așteaptă un om
const STAGGER_MAX = 12                                                             // câte carduri intră în cascadă
const PREVIEW_DELAY_MS = 200                                                       // întârzierea previzualizării la hover
const POLL_MS = 5000                                                               // `briefs` nu e în Realtime: reîncărcare la 5 s
const FACES_MAX = 4                                                                // câte fețe arătăm înainte de „+N”
// Câte brief-uri are o pagină a listei (sub cardul mare)
const LIST_PAGE = 12
const FILTERS: [Filter, string, IconName][] = [['all', 'Toate', 'layers'], ['review', 'De aprobat', 'check'], ['work', 'În lucru', 'activity'], ['failed', 'Eșuate', 'warn']]

// Un brief intră într-un filtru după starea lui (briefStage); aceeași regulă pentru listă și pentru numărătoare.
function inFilter(f: Filter, st: [string, Tone, string]): boolean {
  if (f === 'all') return true
  if (f === 'failed') return st[1] === 'red'
  if (f === 'review') return REVIEW.has(st[0])
  return st[1] === 'blue' && st[0] !== 'Storyboard de aprobat'
}

// Clipul de copertă: întâi cel aprobat, apoi cel de aprobat; cele respinse sau înlocuite nu reprezintă brief-ul.
function bestClip(list: ClipRow[]): ClipRow | undefined {
  const ok = list.filter((c) => c.video_url && c.status !== 'rejected' && c.status !== 'replaced')
  return ok.find((c) => c.status === 'approved') ?? ok[0]
}

// Starea pașilor, din script, cadre, clipuri și postări: aceleași reguli ca s1–s5 din Storyboard.tsx, ca lista și pagina
// brief-ului să spună același lucru. Fără joburile de montaj (nu le aducem în listă): montajul e „în lucru” după scripts.status.
function progressOf(b: Brief, s: ScriptRow | undefined, prog: ProgRow[], clips: ClipRow[], posts: PostRow[]): Progress {
  const st = s?.status ?? ''
  const shots = prog.length
  const kf = prog.filter((p) => p.keyframe_status === 'done').length
  const vd = prog.filter((p) => p.video_status === 'done').length
  const anyFail = (k: 'keyframe_status' | 'video_status') => prog.some((p) => p[k] === 'failed')
  const s1: StepState = b.status === 'failed' ? 'fail' : st === 'draft' ? 'active' : st === 'hold' || st === 'failed' ? 'fail' : s ? 'done' : b.status === 'scripting' ? 'active' : 'todo'
  const s2: StepState = !shots || st === 'draft' ? 'todo' : kf === shots ? 'done' : anyFail('keyframe_status') ? 'fail' : kf || st === 'keyframes' ? 'active' : 'todo'
  const s3: StepState = !shots || st === 'draft' ? 'todo' : vd === shots ? 'done' : anyFail('video_status') ? 'fail' : vd || st === 'videos' ? 'active' : 'todo'
  const s4: StepState = clips.some((c) => c.video_url) ? 'done' : st === 'montage' ? 'active' : 'todo'
  const s5: StepState = posts.some((p) => p.status === 'published') ? 'done' : posts.some((p) => p.status === 'failed') ? 'fail'
    : posts.length || clips.some((c) => c.status === 'approved') ? 'active' : 'todo'
  return { steps: [s1, s2, s3, s4, s5], hold: st === 'hold' }
}

// Încărcarea în lot: 1 interogare pe tabelă (cu .in()), nu una pe brief. Doar select.
async function loadRows(): Promise<{ rows?: Row[]; error?: string }> {
  if (!supabase) return {}
  const b = await supabase.from('briefs').select('*').order('created_at', { ascending: false }).limit(50)
  if (b.error) return { error: b.error.message }
  const briefs = (b.data as Brief[]) ?? []
  if (!briefs.length) return { rows: [] }
  const castIds = [...new Set(briefs.flatMap((x) => (x.cast ?? []).map((c) => c.avatar_id)).filter(Boolean))]
  // Scripturile brief-urilor (doar titlul și hook-ul din storyboard, nu tot JSON-ul) și fețele distribuției, în paralel.
  const [s, a] = await Promise.all([
    supabase.from('scripts').select('id, brief_id, status, created_at, title:storyboard->>title, hook:storyboard->>hook')
      .in('brief_id', briefs.map((x) => x.id)).order('created_at', { ascending: false }),
    castIds.length ? supabase.from('avatars').select('id, name, sheet_url, kind, consent').in('id', castIds) : Promise.resolve({ data: [] }),
  ])
  const scripts = (s.data as ScriptRow[]) ?? []
  const latest = new Map<string, ScriptRow>()                       // ultimul script al fiecărui brief (lista vine descrescător)
  for (const x of scripts) if (x.brief_id && !latest.has(x.brief_id)) latest.set(x.brief_id, x)
  const sids = [...latest.values()].map((x) => x.id)
  // Cadrele (view-ul script_progress: starea și URL-ul cadrului-cheie pe cadru) și clipurile scripturilor.
  const [p, c] = sids.length ? await Promise.all([
    supabase.from('script_progress').select('script_id, shot_index, keyframe_status, keyframe_url, video_status').in('script_id', sids).order('shot_index'),
    // ordinea: cel mai nou întâi, cu id-ul ca departajare, ca aceeași copertă să rămână la fiecare reîncărcare
    supabase.from('clips').select('id, script_id, video_url, status, created_at').in('script_id', sids).order('created_at', { ascending: false }).order('id'),
  ]) : [{ data: [] }, { data: [] }]
  const prog = (p.data as ProgRow[]) ?? []
  const clips = (c.data as ClipRow[]) ?? []
  // Postările clipurilor (doar starea), pentru pasul „Publicat”.
  const ps = clips.length ? await supabase.from('posts').select('clip_id, status').in('clip_id', clips.map((x) => x.id)) : { data: [] }
  const posts = (ps.data as PostRow[]) ?? []
  const faces = new Map(((a.data as Face[]) ?? []).map((f) => [f.id, f]))

  const rows = briefs.map((brief): Row => {
    const sc = latest.get(brief.id)
    const myProg = sc ? prog.filter((x) => x.script_id === sc.id) : []
    const myClips = sc ? clips.filter((x) => x.script_id === sc.id) : []
    const cast = (brief.cast ?? []).map((x) => faces.get(x.avatar_id)).filter((f): f is Face => !!f)
    const kfUrl = myProg.find((x) => x.keyframe_url)?.keyframe_url ?? null
    const clip = bestClip(myClips)
    const clipUrl = mediaUrl(clip?.video_url ?? null)
    const faceUrl = mediaUrl(cast.find((f) => f.sheet_url)?.sheet_url ?? null)
    const cover: Cover = clipUrl ? { kind: 'video', url: clipUrl, poster: kfUrl }
      : kfUrl ? { kind: 'image', url: kfUrl }
      : faceUrl ? { kind: 'image', url: faceUrl } : { kind: 'none' }
    const hasClip = myClips.some((x) => x.video_url)
    const n: Counts = { shots: myProg.length, kf: myProg.filter((x) => x.keyframe_status === 'done').length, vd: myProg.filter((x) => x.video_status === 'done').length,
      clips: myClips.filter((x) => x.video_url && x.status !== 'replaced' && x.status !== 'rejected').length }
    return { b: brief, s: sc, clip: hasClip, cover, faces: cast, prog: progressOf(brief, sc, myProg, myClips, posts.filter((x) => myClips.some((c) => c.id === x.clip_id))), n }
  })
  return { rows }
}

// ───── Previzualizarea la hover: un singur video odată, doar pe dispozitive cu hover și fără mișcare redusă ─────
let playing: HTMLVideoElement | null = null
const canPreview = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Leagă un <video> de hover-ul cardului: pornește fără sunet după 200 ms, se oprește și revine la cadrul de copertă la ieșire.
function usePreview() {
  const ref = useRef<HTMLVideoElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const stop = () => {
    window.clearTimeout(timer.current)
    const v = ref.current
    if (!v) return
    v.pause()
    v.currentTime = POSTER_AT_S                                     // înapoi la cadrul de copertă
    if (playing === v) playing = null
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return {
    ref,
    onPointerEnter: (e: RPointerEvent) => {
      if (e.pointerType !== 'mouse' || !ref.current || !canPreview()) return
      timer.current = window.setTimeout(() => {
        const v = ref.current
        if (!v) return
        if (playing && playing !== v) { playing.pause(); playing.currentTime = POSTER_AT_S }   // un singur video odată
        playing = v
        v.muted = true
        v.play().catch(() => {})                                    // browserul poate refuza; coperta rămâne
      }, PREVIEW_DELAY_MS)
    },
    onPointerLeave: stop,
  }
}

// Coperta: video (posterul WebP, clipul abia la hover), imagine sau placeholder cu titlul pe fundalul de brand.
function CoverMedia({ cover, title, videoRef, big }: { cover: Cover; title: string; videoRef: RefObject<HTMLVideoElement | null>; big?: boolean }) {
  if (cover.kind === 'video') return (
    <>
      {/* Pe cardul mare clipul vertical stă întreg (cu eticheta AI vizibilă), peste cadrul-cheie estompat ca fundal */}
      {big && cover.poster && <img className="bf-cv-bg" src={cover.poster} alt="" aria-hidden="true" loading="lazy" decoding="async" />}
      <VideoCover src={cover.url} videoRef={videoRef} loop />
      <span className="bf-cv-play" aria-hidden="true"><Icon name="play" size={big ? 18 : 14} /></span>
    </>
  )
  if (cover.kind === 'image') return <Img src={cover.url} alt="" width={big ? 800 : 400} height={big ? 500 : 500} />
  return <span className="bf-cv-ph" aria-hidden="true"><span>{title}</span></span>
}

// Fețele distribuției: cerculețe suprapuse, apoi numele, cu bifa de verificat la artiștii cu acord scris.
function Cast({ faces }: { faces: Face[] }) {
  if (!faces.length) return <span className="bf-cast-none">Fără distribuție</span>
  const shown = faces.slice(0, FACES_MAX)
  return (
    <span className="bf-castrow">
      <span className="bf-stack" aria-hidden="true">
        {shown.map((f) => {
          const pic = mediaUrl(f.sheet_url)
          return pic ? <Img key={f.id} src={pic} alt="" width={28} height={28} className="bf-face-sm" />
            : <span key={f.id} className="initials bf-face-sm">{initialsOf(f.name)}</span>
        })}
        {faces.length > FACES_MAX && <span className="bf-face-sm bf-face-more">+{faces.length - FACES_MAX}</span>}
      </span>
      <span className="bf-cast-names one-line">
        {shown.map((f, i) => (
          <span key={f.id} className="bf-castn">{f.name}{isVerified(f) && <VerifiedBadge size={14} />}{i < shown.length - 1 && ','}</span>
        ))}
      </span>
    </span>
  )
}

// Bara de pași a producției: 5 segmente, fiecare în starea lui (gata albastru, în lucru jumătate, oprit roșu sau chihlimbar
// la oprirea de om, urmează gri). Textul numește primul pas care nu e gata, cu starea lui.
function Steps({ prog, labels }: { prog: Progress; labels?: boolean }) {
  const cur = prog.steps.findIndex((x) => x !== 'done')
  const label = cur === -1 ? 'Publicat' : `Pasul ${cur + 1} din ${STEPS.length} · ${STEPS[cur]}, ${STEP_WORD[prog.steps[cur]]}`
  return (
    <div className={`bf-steps-bar${labels ? ' with-labels' : ''}`} role="img" aria-label={`Producția: ${label}`}>
      <ol aria-hidden="true">
        {STEPS.map((name, i) => (
          <li key={name} className={`st-${prog.steps[i]}${prog.hold && prog.steps[i] === 'fail' ? ' hold' : ''}${i === cur ? ' cur' : ''}`}>
            <span className="bf-seg" />
            {labels && <span className="bf-seg-label">{name}</span>}
          </li>
        ))}
      </ol>
      {!labels && <span className="bf-steps-text">{label}</span>}
    </div>
  )
}

// Un card de brief: varianta mare (sus) sau cea din grilă. Duce la pagina brief-ului când există storyboard.
function BriefCard({ r, big, index }: { r: Row; big?: boolean; index: number }) {
  const pv = usePreview()
  const st = briefStage(r.b, r.s ? { ...r.s, storyboard: null } : undefined, r.clip)
  const title = r.s?.title || r.b.subject
  const idea = r.s?.title ? r.b.subject : r.s?.hook || r.b.theme || ''          // ideea: subiectul, dacă titlul vine din storyboard
  const goal = goalLabel(r.b)
  const inner = (
    <>
      <div className="bf-cv">
        <CoverMedia cover={r.cover} title={title} videoRef={pv.ref} big={big} />
      </div>
      <div className="bf-cb">
        {big && <span className="bf-eyebrow">{REVIEW.has(st[0]) ? 'Așteaptă aprobarea ta' : 'Cel mai recent'}</span>}
        <span className={`pill pill-${st[1]}`}>{st[0]}</span>
        <h2 className="bf-ctitle">{title}</h2>
        {idea && <p className="bf-cidea">{idea}</p>}
        <Cast faces={r.faces} />
        {/* Cardul mare: cifrele producției în plăcuțe, ca la Avatare; pașii și rândul de jos coboară spre bază */}
        {big && r.s && (
          <div className="bf-stats">
            <span className="bf-stat"><b>{r.n.kf}/{r.n.shots}</b>cadre-cheie</span>
            <span className="bf-stat"><b>{r.n.vd}/{r.n.shots}</b>video pe cadre</span>
            <span className="bf-stat"><b>{r.n.clips}</b>{r.n.clips === 1 ? 'clip montat' : 'clipuri montate'}</span>
          </div>
        )}
        <Steps prog={r.prog} labels={big} />
        <div className="bf-cfoot">
          <span className="one-line">{goal}</span>
          <span className="bf-dot" aria-hidden="true">·</span>
          <time dateTime={r.b.updated_at} className="one-line">{when(r.b.updated_at)}</time>
          {big && r.s && <span className="bf-cta">Deschide<Icon name="chev" size={14} /></span>}
        </div>
      </div>
    </>
  )
  const cls = `bf-card${big ? ' big' : ''}${r.s ? '' : ' static'}`
  // Intrarea în cascadă: primele 12 carduri, 30 ms pe index (vezi .bf-cell în briefuri.css).
  const style = { '--i': Math.min(index, STAGGER_MAX - 1) } as CSSProperties
  return (
    <div className={`bf-cell${big ? ' big' : ''}`} style={style}>
      {r.s ? <Link to={`/briefuri/${r.b.id}`} className={cls} onPointerEnter={pv.onPointerEnter} onPointerLeave={pv.onPointerLeave} aria-label={`${title}, ${st[0]}`}>{inner}</Link>
        : <article className={cls} onPointerEnter={pv.onPointerEnter} onPointerLeave={pv.onPointerLeave}>{inner}</article>}
    </div>
  )
}

// Pagina: încarcă lotul la 5 s, filtrează după căutare și stare, alege cardul mare și desenează grila.
export default function Briefuri() {
  const created = (useLocation().state as { created?: boolean } | null)?.created
  const [rows, setRows] = useSticky<Row[] | null>('briefuri.v2', null)
  const [err, setErr] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)   // pagina listei de brief-uri (căutarea și filtrul o readuc la 0)

  useEffect(() => {
    let alive = true
    async function load() {
      const res = await loadRows()
      if (!alive) return
      if (res.error) { setErr(res.error); return }
      setErr(null)
      if (res.rows) setRows(res.rows)
    }
    load()
    const t = setInterval(load, POLL_MS)
    return () => { alive = false; clearInterval(t) }
  }, [])

  const staged = (rows ?? []).map((r) => ({ r, st: briefStage(r.b, r.s ? { ...r.s, storyboard: null } : undefined, r.clip) }))
  const needle = q.trim().toLowerCase()
  const shown = staged.filter((x) => (!needle || [x.r.s?.title, x.r.b.subject].join(' ').toLowerCase().includes(needle)) && inFilter(filter, x.st))
  const count = (f: Filter) => staged.filter((x) => inFilter(f, x.st)).length
  // Cardul mare: brief-ul care așteaptă un om; altfel cel mai recent (lista vine descrescător după creare).
  const hero = shown.find((x) => REVIEW.has(x.st[0])) ?? shown[0]
  const rest = shown.filter((x) => x !== hero)
  const restPg = paged(rest, page, LIST_PAGE)   // brief-urile paginii curente din listă

  return (
    <>
      <PageHeader title="Brief-uri" subtitle="Fiecare idee, de la brief la clipul publicat; starea se actualizează singură." />

      {created && <div className="alert alert-ok fade-in bf-alert">Brief-ul a pornit. Apare aici cu starea lui; storyboard-ul vine în câteva minute.</div>}
      {err && <div className="alert alert-error bf-alert">Nu se încarcă lista: {err}</div>}

      {/* Un singur rând de control: căutarea în stânga, filtrul de stare în dreapta (pe telefon, meniu compact). */}
      <div className="bf-toolbar">
        <Toolbar search={q} onSearch={(v) => { setQ(v); setPage(0) }} placeholder="Caută un brief">
          <FilterBar value={filter} onChange={(f) => { setFilter(f); setPage(0) }}
            options={FILTERS.map(([f, l, ic]) => [f, f !== 'all' && rows ? `${l} · ${count(f)}` : l, ic] as [Filter, string, IconName])} />
        </Toolbar>
      </div>

      {rows === null ? (
        // Încărcare: scheletele cu forma finală (cardul mare + trei carduri), fără salt de layout.
        <div aria-busy="true">
          <div className="skeleton shimmer bf-skel-hero" />
          <div className="bf-grid">{[0, 1, 2].map((i) => <div key={i} className="skeleton shimmer bf-skel-card" />)}</div>
        </div>
      ) : !hero ? (
        // Ecranul gol: un buton spre creare doar când nu există niciun brief; când filtrul nu prinde nimic, fără buton.
        <section className="card empty bf-empty">
          <span className="bubble"><Icon name="doc" size={30} /></span>
          <h2>{rows.length ? 'Niciun brief aici' : 'Niciun brief încă'}</h2>
          <p className="muted">{rows.length ? 'Schimbă filtrul sau caută alt titlu.' : 'Scrie o idee; sistemul o transformă în storyboard, apoi în clip.'}</p>
          {!rows.length && <Link to="/briefuri/nou" className="btn btn-primary"><Icon name="edit" size={16} />Scrie primul brief</Link>}
        </section>
      ) : (
        <>
          <BriefCard r={hero.r} big index={0} />
          {rest.length > 0 && (
            <section aria-labelledby="bf-grid-title">
              <div className="bf-section-head">
                <h2 id="bf-grid-title">Celelalte brief-uri</h2>
                <span className="bf-section-count">{rest.length}</span>
              </div>
              <div className="bf-grid">
                {restPg.rows.map((x, i) => <BriefCard key={x.r.b.id} r={x.r} index={i + 1} />)}
              </div>
              <Pager page={restPg.page} pages={restPg.pages} total={rest.length} unit="brief-uri" onPage={setPage} />
            </section>
          )}
        </>
      )}
    </>
  )
}

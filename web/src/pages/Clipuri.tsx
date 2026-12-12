// Biblioteca de clipuri (ruta /clipuri, docs/17-interfata.md): momentele din emisiuni grupate pe emisiune, apoi clipurile generate cu AI.
// Citește `clips` (cu storyboard-ul scenariului) și joburile `clip.extract` (titlul și starea emisiunii), live prin Realtime + la 15 s.
// Nu scrie nimic. Antet: PageHeader; un singur rând de control: Toolbar (căutare + filtrul Toate / Din emisiuni / Generate cu AI).
// Aspect (limbajul vizual v2, aceeași familie cu Avatare și Trenduri): banda „De aprobat acum” sus, apoi fiecare emisiune ca
// secțiune cu antet vizual și galeria verticală a momentelor (MomentCard 9:16, 4 / 3 / 2 pe rând). Stilurile: styles/clipuri.css.
// Joburile nu mai apar aici (sunt pe pagina /joburi); la final rămâne doar o legătură discretă spre ele.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { isClipping, mediaUrl, type Clip, type Job, type StoryMeta } from '../lib/data'
import MomentCard from '../components/MomentCard'
import Icon from '../components/Icon'
import { STORY_COLS, storyOf, useSticky } from '../lib/cache'
import FilterBar from '../components/FilterBar'
import PageHeader from '../components/PageHeader'
import Toolbar from '../components/Toolbar'
import '../styles/clipuri.css'

type Filter = 'all' | 'clipping' | 'ai'
// Un moment (sau un clip generat) = un scenariu, cu variantele lui.
type Group = { id: string; sb: StoryMeta | null; clips: Clip[]; at: string }
// O emisiune = jobul clip.extract, cu momentele ei.
type Project = { id: string; title: string; status: Job['status'] | null; at: string; moments: Group[] }

// Câte momente arată o emisiune înainte de „Vezi toate” (două rânduri de câte 4 pe desktop).
const PREVIEW = 8
// Câte momente intră în banda „De aprobat acum” (un rând pe desktop).
const PENDING = 4

// Textul căutat se potrivește cu titlul sau citatul momentului (fără diacritice, fără majuscule).
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const matches = (g: Group, q: string) => !q || norm(`${g.sb?.title ?? ''} ${g.sb?.shots?.[0]?.on_screen_text ?? ''}`).includes(q)

// Componenta paginii: încarcă clipurile și emisiunile, le grupează și desenează biblioteca.
export default function Clipuri() {
  const [clips, setClips] = useSticky<Clip[] | null>('clipuri.clips', null)   // null = se încarcă prima dată
  const [err, setErr] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [episodes, setEpisodes] = useSticky<Job[]>('clipuri.episodes', [])   // joburile clip.extract (titlu, stare)
  const [openAll, setOpenAll] = useState<Record<string, boolean>>({})        // emisiunile desfăcute complet

  useEffect(() => {
    const sb = supabase
    if (!sb) return
    let alive = true
    // Citește clipurile (cu storyboard-ul) și joburile clip.extract (titlul și starea emisiunilor).
    async function load() {
      if (!sb) return
      const [c, e] = await Promise.all([
        sb.from('clips').select(`id, script_id, variant, video_url, status, ai_label, created_at, scripts(brief_id, ${STORY_COLS})`).order('created_at', { ascending: false }).limit(400),
        sb.from('jobs').select('id, input, status, created_at').eq('type', 'clip.extract').order('created_at', { ascending: false }).limit(30),
      ])
      if (!alive) return
      if (c.error) { setErr(c.error.message); return }
      setErr(null)
      setClips(((c.data as unknown as (Clip & { scripts: Parameters<typeof storyOf>[0] & { brief_id?: string } })[]) ?? []).map((x) => ({ ...x, scripts: { brief_id: x.scripts?.brief_id, storyboard: storyOf(x.scripts) } })))
      setEpisodes((e.data as Job[]) ?? [])
    }
    load()
    // Realtime pe jobs (starea emisiunii) și clips (migrarea 1); interogarea la 15 s e plasa de siguranță.
    const ch = sb.channel('clipuri')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clips' }, () => load())
      .subscribe()
    const t = setInterval(load, 15000)
    return () => { alive = false; clearInterval(t); sb.removeChannel(ch) }
  }, [])

  // CC1: un card pe moment (clipping, grupat pe emisiune) sau pe clip (pipeline), cu variantele în card; nicio dublură de titlu.
  const groups = new Map<string, Group>()
  for (const c of clips ?? []) {
    if (c.status === 'replaced') continue
    const g = groups.get(c.script_id) ?? { id: c.script_id, sb: c.scripts?.storyboard ?? null, clips: [], at: c.created_at }
    g.clips.push(c)
    if (c.created_at > g.at) g.at = c.created_at
    groups.set(c.script_id, g)
  }
  const all = [...groups.values()].sort((a, b) => b.at.localeCompare(a.at))
  const projects = new Map<string, Project>()
  for (const g of all.filter((x) => isClipping(x.sb))) {
    const jid = g.sb?.source?.job_id ?? 'fara-episod'
    const ep = episodes.find((e) => e.id === jid)
    const title = (ep?.input?.title as string) || (g.sb?.source?.url ?? '') || (ep?.input?.url as string) || 'Emisiune'
    const p = projects.get(jid) ?? { id: jid, title, status: ep?.status ?? null, at: g.at, moments: [] }
    p.moments.push(g)
    projects.set(jid, p)
  }
  for (const p of projects.values()) p.moments.sort((a, b) => (a.sb?.source?.start_s ?? 0) - (b.sb?.source?.start_s ?? 0))
  const generated = all.filter((x) => !isClipping(x.sb))

  // Ce se vede după filtru și căutare (doar afișare; datele rămân aceleași).
  const q = norm(search.trim())
  const showClipping = filter !== 'ai' ? [...projects.values()].map((p) => ({ ...p, hits: p.moments.filter((m) => matches(m, q)) })).filter((p) => p.hits.length > 0) : []
  const showGenerated = filter !== 'clipping' ? generated.filter((g) => matches(g, q)) : []
  const empty = showClipping.length === 0 && showGenerated.length === 0

  // Banda „De aprobat acum”: primele 4 momente (cele mai recente) cu o variantă montată care așteaptă decizia; doar fără căutare.
  const pending = [...showClipping.flatMap((p) => p.hits), ...showGenerated]
    .filter((m) => m.clips.some((c) => c.status === 'draft' && c.video_url))
    .sort((a, b) => b.at.localeCompare(a.at))
  const pendingTop = q ? [] : pending.slice(0, PENDING)
  const firstPending = pendingTop[0]?.clips.find((c) => c.status === 'draft' && c.video_url)

  return (
    <>
      <PageHeader title="Clipuri" subtitle="Momentele tăiate din emisiuni și clipurile generate, gata de aprobat." />

      <Toolbar search={search} onSearch={setSearch} placeholder="Caută un moment">
        <FilterBar value={filter} onChange={setFilter} options={[['all', 'Toate'], ['clipping', `Din emisiuni · ${projects.size}`], ['ai', `Generate cu AI · ${generated.length}`]]} />
      </Toolbar>

      {err && <div className="alert alert-error clip-alert">Clipurile nu se încarcă: {err}</div>}

      {clips === null ? (
        // Prima încărcare: un rând de schelete 9:16, cu proporția cardului real (fără salt de layout).
        <div className="mc-grid" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton shimmer clip-skel" />)}</div>
      ) : empty ? (
        <section className="card empty">
          <span className="bubble"><Icon name="clip" size={30} /></span>
          <h2>{clips.length ? 'Niciun clip nu se potrivește' : 'Niciun clip încă'}</h2>
          <p className="muted">{clips.length ? 'Schimbă căutarea sau filtrul.' : 'Pornește din „+ Creează”: un clip dintr-o idee sau clipuri dintr-o emisiune. Apar aici după montaj.'}</p>
          {!clips.length && <Link to="/briefuri/nou" className="btn btn-primary">Creează un brief</Link>}
        </section>
      ) : (
        <div className="clip-lib">
          {/* Banda de sus, ca „cel mai bun trend” din Trenduri: ce așteaptă decizia acum, cu acțiunea principală a ecranului. */}
          {pendingTop.length > 0 && (
            <section className="card clip-pending" aria-labelledby="clip-pending-title">
              <div className="clip-pending-head">
                <div className="clip-pending-text">
                  <span className="clip-eyebrow">De aprobat acum</span>
                  <h2 id="clip-pending-title">{pending.length} {pending.length === 1 ? 'moment așteaptă' : 'momente așteaptă'} decizia ta</h2>
                  <p className="clip-pending-sub">Cele mai noi, cu variantele montate. Deschide unul, alege varianta și aprobă.</p>
                </div>
                {firstPending && <Link to={`/clipuri/${firstPending.id}`} className="btn btn-primary">Începe cu primul</Link>}
              </div>
              <div className="mc-grid">
                {pendingTop.map((m, i) => <MomentCard key={m.id} sb={m.sb} clips={m.clips} index={i} />)}
              </div>
            </section>
          )}

          {showClipping.map((p) => {
            // Rezumatul emisiunii: variante, de aprobat, aprobate, cadrul de copertă și starea (eticheta).
            const variants = p.moments.reduce((t, m) => t + m.clips.length, 0)
            const toApprove = p.moments.reduce((t, m) => t + m.clips.filter((c) => c.status === 'draft' && c.video_url).length, 0)
            const approved = p.moments.reduce((t, m) => t + m.clips.filter((c) => c.status === 'approved').length, 0)
            // Emisiunea n-are copertă proprie (jobul nu o scrie): folosim cadrul primului moment cu video.
            const cover = p.moments.flatMap((m) => m.clips).find((c) => c.video_url)
            const coverSrc = cover ? mediaUrl(cover.video_url) : null
            const [st, tone] = p.status === 'running' || p.status === 'queued' ? ['Se taie', 'blue'] : toApprove ? [`${toApprove} de aprobat`, 'amber'] : approved ? [`${approved} aprobate`, 'green'] : ['Gata', 'gray']
            // Cu căutare activă se văd toate potrivirile; altfel primele PREVIEW, restul la cerere.
            const collapsed = !q && p.hits.length > PREVIEW && !openAll[p.id]
            const shown = collapsed ? p.hits.slice(0, PREVIEW) : p.hits
            return (
              <section key={p.id} className="clip-group" aria-label={p.title}>
                {/* Antetul emisiunii: cadrul 16:9, titlul, cifrele, starea și acțiunea secundară „Deschide emisiunea”. */}
                <header className="clip-ep">
                  <span className="clip-ep-cover" aria-hidden="true">
                    {coverSrc ? <video src={`${coverSrc}#t=0.5`} preload="metadata" muted playsInline tabIndex={-1} /> : <Icon name="play" size={18} />}
                  </span>
                  <div className="clip-ep-info">
                    <h2 className="clip-ep-title">{p.title}</h2>
                    <div className="clip-ep-meta">
                      <span>{p.moments.length} {p.moments.length === 1 ? 'moment' : 'momente'} · {variants} {variants === 1 ? 'variantă' : 'variante'}</span>
                      <span className={`pill pill-${tone}`}>{st}</span>
                    </div>
                  </div>
                  <Link to={`/clipping?ep=${p.id}`} className="btn btn-secondary clip-ep-open">Deschide emisiunea</Link>
                </header>
                <div className="mc-grid">
                  {shown.map((m, i) => <MomentCard key={m.id} sb={m.sb} clips={m.clips} index={i} />)}
                </div>
                {collapsed && <button type="button" className="btn btn-secondary clip-more" onClick={() => setOpenAll({ ...openAll, [p.id]: true })}>Vezi toate cele {p.hits.length} momente</button>}
              </section>
            )
          })}
          {showGenerated.length > 0 && (
            <section className="clip-group" aria-labelledby="clip-gen-title">
              <header className="clip-section-head">
                <h2 id="clip-gen-title">Generate cu AI</h2>
                <span className="clip-section-count">{showGenerated.length}</span>
              </header>
              <div className="mc-grid">
                {showGenerated.map((g, i) => <MomentCard key={g.id} sb={g.sb} clips={g.clips} index={i} />)}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Pașii de producție și costurile lor stau pe pagina Joburi. */}
      <p className="clip-foot">Pașii de producție și costul fiecăruia: <Link to="/joburi">Joburi<Icon name="chev" size={14} /></Link></p>
    </>
  )
}

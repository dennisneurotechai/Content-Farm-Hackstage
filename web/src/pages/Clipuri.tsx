import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { JOB_STATUS, duration, isClipping, mediaUrl, modelLabel, money, type Clip, type Job, type StoryMeta } from '../lib/data'
import MomentCard from '../components/MomentCard'
import Icon from '../components/Icon'
import { LazyVideo } from '../components/Media'
import { STORY_COLS, storyOf, useSticky } from '../lib/cache'
import { describeJob, useJobTitles } from '../lib/jobTitles'
import FilterBar from '../components/FilterBar'

type Filter = 'all' | 'clipping' | 'ai'
type Group = { id: string; sb: StoryMeta | null; clips: Clip[]; at: string }
type Project = { id: string; title: string; status: Job['status'] | null; at: string; moments: Group[] }

// Clipuri (docs/design/ecrane/Clipuri.dc.html): galeria din `clips` și joburile din `jobs`, live prin Realtime.
export default function Clipuri() {
  const [clips, setClips] = useSticky<Clip[] | null>('clipuri.clips', null)
  const [jobs, setJobs] = useSticky<Job[]>('clipuri.jobs', [])
  useJobTitles(jobs)
  const [err, setErr] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [episodes, setEpisodes] = useSticky<Job[]>('clipuri.episodes', [])
  const [openAll, setOpenAll] = useState<Record<string, boolean>>({})

  useEffect(() => {
    const sb = supabase
    if (!sb) return
    let alive = true
    async function load() {
      if (!sb) return
      const [c, j, e] = await Promise.all([
        sb.from('clips').select(`id, script_id, variant, video_url, status, ai_label, created_at, scripts(brief_id, ${STORY_COLS})`).order('created_at', { ascending: false }).limit(400),
        sb.from('jobs').select('*').order('created_at', { ascending: false }).limit(25),
        sb.from('jobs').select('id, input, status, created_at').eq('type', 'clip.extract').order('created_at', { ascending: false }).limit(30),
      ])
      if (!alive) return
      if (c.error) { setErr(c.error.message); return }
      setErr(null)
      setClips(((c.data as unknown as (Clip & { scripts: Parameters<typeof storyOf>[0] & { brief_id?: string } })[]) ?? []).map((x) => ({ ...x, scripts: { brief_id: x.scripts?.brief_id, storyboard: storyOf(x.scripts) } })))
      setJobs((j.data as Job[]) ?? [])
      setEpisodes((e.data as Job[]) ?? [])
    }
    load()
    // Realtime pe jobs și clips (migrarea 1); interogarea la 15 s e plasa de siguranță.
    const ch = sb.channel('clipuri')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clips' }, () => load())
      .subscribe()
    const t = setInterval(load, 15000)
    return () => { alive = false; clearInterval(t); sb.removeChannel(ch) }
  }, [])

  // CC1: un card pe moment (clipping, grupat pe episod) sau pe clip (pipeline), cu variantele în card; nicio dublură de titlu.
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
  const showClipping = filter !== 'ai' ? [...projects.values()] : []
  const showGenerated = filter !== 'clipping' ? generated : []
  const empty = showClipping.length === 0 && showGenerated.length === 0
  const total = jobs.reduce((s, j) => s + (j.cost_usd ?? 0), 0)

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Clipuri</h1>
          <p>Clipurile montate, gata de aprobat, și fiecare job din spatele lor, cu costul măsurat.</p>
        </div>
        <div className="title-actions"><Link to="/briefuri/nou" className="btn btn-primary">+ Brief</Link></div>
      </div>
      {err && <div className="alert alert-error" style={{ marginBottom: 16 }}>Nu se încarcă: {err}</div>}

      <FilterBar value={filter} onChange={setFilter} options={[['all', 'Toate'], ['clipping', `Clipping · ${projects.size}`], ['ai', `Generate cu AI · ${generated.length}`]]} />

      {clips === null ? (
        <div className="moments" style={{ marginBottom: 40 }}>{[0, 1].map((i) => <div key={i} className="skeleton shimmer" style={{ height: 196 }} />)}</div>
      ) : empty ? (
        <section className="card empty" style={{ marginBottom: 40 }}>
          <span className="bubble"><Icon name="clip" size={30} /></span>
          <h2 style={{ fontSize: 20 }}>{clips.length ? 'Niciun clip cu filtrul ăsta' : 'Niciun clip încă'}</h2>
          <p className="muted">Pornește un brief sau o emisiune în Clipping; clipurile apar aici după montaj.</p>
          <Link to="/briefuri/nou" className="btn btn-primary">+ Brief</Link>
        </section>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28, marginBottom: 40 }}>
          {showClipping.map((p) => {
            const variants = p.moments.reduce((t, m) => t + m.clips.length, 0)
            const toApprove = p.moments.reduce((t, m) => t + m.clips.filter((c) => c.status === 'draft' && c.video_url).length, 0)
            const approved = p.moments.reduce((t, m) => t + m.clips.filter((c) => c.status === 'approved').length, 0)
            const cover = p.moments.flatMap((m) => m.clips).find((c) => c.video_url)
            const many = p.moments.length > 4 && !openAll[p.id]
            const shown = many ? p.moments.slice(0, 4) : p.moments
            const [st, tone] = p.status === 'running' || p.status === 'queued' ? ['Se taie', 'blue'] : toApprove ? [`${toApprove} de aprobat`, 'blue'] : approved ? [`${approved} aprobate`, 'green'] : ['Gata', 'gray']
            return (
              <section key={p.id}>
                <div className="card project-head">
                  <div className="project-cover">{cover?.video_url && <LazyVideo src={mediaUrl(cover.video_url)!} />}</div>
                  <div style={{ flex: '1 1 0', minWidth: 0 }}>
                    <div className="muted small" style={{ fontWeight: 600 }}>Clipping din emisiune</div>
                    <h2 className="one-line" style={{ marginTop: 2 }}>{p.title}</h2>
                    <div className="muted small one-line" style={{ marginTop: 4 }}>{p.moments.length} {p.moments.length === 1 ? 'moment' : 'momente'} · {variants} {variants === 1 ? 'variantă' : 'variante'}</div>
                    <span className={`pill pill-${tone} show-mobile`} style={{ marginTop: 6, width: 'fit-content' }}>{st}</span>
                  </div>
                  <span className={`pill pill-${tone} hide-mobile`}>{st}</span>
                  <Link to={`/clipping?ep=${p.id}`} className="btn btn-secondary btn-sm hide-mobile">Deschide</Link>
                </div>
                <div className="moments" style={{ marginTop: 12 }}>
                  {shown.map((m) => <MomentCard key={m.id} sb={m.sb} clips={m.clips} />)}
                </div>
                {many && <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 12 }} onClick={() => setOpenAll({ ...openAll, [p.id]: true })}>Vezi toate cele {p.moments.length} momente</button>}
              </section>
            )
          })}
          {showGenerated.length > 0 && (
            <section>
              {filter === 'all' && showClipping.length > 0 && <h2 style={{ margin: '0 4px 12px' }}>Generate cu AI</h2>}
              <div className="moments">
                {showGenerated.map((g) => <MomentCard key={g.id} sb={g.sb} clips={g.clips} />)}
              </div>
            </section>
          )}
        </div>
      )}

      <section className="card" style={{ padding: '24px 8px 8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px 12px' }}>
          <div style={{ flexGrow: 1 }}>
            <h2>Joburile</h2>
            <div className="muted small" style={{ marginTop: 2 }}>Ultimele 25 · se actualizează singur · <Link to="/joburi">toate joburile</Link></div>
          </div>
          <span style={{ fontSize: 14 }} className="muted">Cost <b style={{ color: 'var(--text)' }}>{money(total)}</b></span>
        </div>
        {jobs.length === 0 ? (
          <p className="muted" style={{ padding: '8px 16px 20px' }}>Niciun job încă.</p>
        ) : (
          <>
          <div className="show-mobile" style={{ flexDirection: 'column', padding: '0 16px 8px' }}>
            {jobs.map((j) => {
              const [label, tone] = JOB_STATUS[j.status]
              return (
                <Link key={j.id} to={`/joburi/${j.id}`} className="row-line" style={{ color: 'inherit', textDecoration: 'none' }}>
                  <span style={{ flexGrow: 1, minWidth: 0 }}>
                    <span className="one-line" style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{describeJob(j).title}</span>
                    <span className="one-line muted" style={{ display: 'block', fontSize: 12 }}>{describeJob(j).action} · {j.model ? modelLabel(j.model) : j.provider ?? '–'} · {money(j.cost_usd)}</span>
                  </span>
                  <span className={`pill pill-${tone}`}>{label}</span>
                </Link>
              )
            })}
          </div>
          <div className="table-wrap hide-mobile">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col" style={{ width: '28%' }}>Pasul</th>
                  <th scope="col" style={{ width: '20%' }}>Model</th>
                  <th scope="col" style={{ width: '18%' }}>Status</th>
                  <th scope="col" className="num" style={{ width: '10%' }}>Durată</th>
                  <th scope="col" className="num" style={{ width: '12%' }}>Cost</th>
                  <th scope="col" className="num hide-mobile" style={{ width: '12%' }}>Credite</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => {
                  const [label, tone] = JOB_STATUS[j.status]
                  return (
                    <tr key={j.id}>
                      <th scope="row"><Link to={`/joburi/${j.id}`} style={{ color: 'inherit', textDecoration: 'none' }}><span className="one-line" style={{ display: 'block', maxWidth: 300 }}>{describeJob(j).title}</span><span className="muted one-line" style={{ display: 'block', fontSize: 12, fontWeight: 400, maxWidth: 300 }}>{describeJob(j).action}</span></Link></th>
                      <td className="muted">{j.model ? modelLabel(j.model) : j.provider ?? '–'}</td>
                      <td>
                        <span className={`pill pill-${tone}`} title={j.error ?? undefined}>{label}{j.status === 'failed' || j.attempts > 1 ? ` · ${j.attempts}/${j.max_attempts}` : ''}</span>
                      </td>
                      <td className="num">{duration(j.started_at, j.finished_at)}</td>
                      <td className="num">{money(j.cost_usd)}</td>
                      <td className="num hide-mobile muted">{j.cost_credits?.toLocaleString('ro-RO') ?? '–'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
      <p className="muted" style={{ fontSize: 12, margin: '16px 8px 0' }}>Costurile sunt cele măsurate la fiecare pas, nu estimări.</p>
    </>
  )
}
